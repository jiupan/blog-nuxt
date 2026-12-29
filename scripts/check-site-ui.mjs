import assert from 'node:assert/strict'
import { chromium } from 'playwright'

export async function checkSiteUi(base) {
  assert.equal(base, 'http://127.0.0.1:49081')
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
    page.setDefaultTimeout(15000)
    await page.route('**/*', route => route.request().url().startsWith(base + '/') ? route.continue() : route.abort())
    const visit = async path => {
      const response = await page.goto(base + path)
      assert.equal(response.status(), 200)
      await page.waitForLoadState('networkidle')
      assert.equal(await page.locator('main').count(), 1)
    }
    const checkSidebar = async visible => {
      const sidebar = page.locator('aside.public-sidebar')
      assert.equal(await sidebar.count(), 1)
      assert.equal(await sidebar.isVisible(), visible, page.url())
    }
    const metrics = []
    page.on('request', request => {
      if (request.url() !== base + '/api/vitals') return
      const sample = request.postDataJSON()
      if (sample) metrics.push(sample)
    })
    await visit('/')
    await checkSidebar(false)
    const cards = page.locator('[data-post-list] article')
    const links = await cards.locator('h2 a').evaluateAll(nodes => nodes.map(node => node.href))
    assert.ok(links.length > 0)
    assert.equal(new Set(links).size, await cards.count())
    const trigger = page.getByRole('button', { name: '打开侧边菜单' })
    await trigger.press('Enter')
    const menu = page.getByRole('dialog', { name: '侧边菜单' })
    await menu.waitFor()
    const close = menu.getByRole('button', { name: '关闭侧边菜单' })
    await close.and(page.locator(':focus')).waitFor()
    assert.notEqual(await close.evaluate(el => getComputedStyle(el).outlineStyle), 'none')
    const panel = menu.locator('.mobile-sidebar-panel')
    const bounds = await panel.boundingBox()
    assert.ok(bounds && bounds.width > 390 * 0.76 && bounds.x > 0 && bounds.x + bounds.width < 390)
    assert.equal(await panel.evaluate(el => el.scrollWidth <= el.clientWidth), true)
    assert.equal(await menu.locator('.mobile-stats-card a').count(), 3)
    assert.equal(await menu.locator('.mobile-panel-header button').count(), 1)
    const firstLink = menu.locator('.mobile-stats-card a').first()
    await firstLink.focus()
    await page.keyboard.press('Shift+Tab')
    assert.equal(await menu.locator('a,button').last().evaluate(el => el === document.activeElement), true)
    await page.keyboard.press('Tab')
    assert.equal(await firstLink.evaluate(el => el === document.activeElement), true)
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })
    await page.locator('.mobile-menu-button:focus').waitFor()
    await trigger.tap()
    await close.and(page.locator(':focus')).waitFor()
    assert.equal(await close.evaluate(el => getComputedStyle(el).outlineStyle), 'none')
    await page.keyboard.press('Tab')
    const accountLink = menu.locator('.mobile-account-link:focus')
    assert.notEqual(await accountLink.evaluate(el => getComputedStyle(el).outlineStyle), 'none')
    await close.tap()
    await menu.waitFor({ state: 'hidden' })
    for (const path of ['/archive', '/categories/notes', '/tags/nuxt']) {
      await visit(path)
      await checkSidebar(false)
    }

    await visit('/lab')
    await page.getByRole('button', { name: '打开文章总结器' }).click()
    await page.locator('.summary-select-button').click()
    const input = page.getByRole('searchbox', { name: '搜索文章标题' })
    await input.fill('第一篇博客')
    await page.getByRole('button', { name: '第一篇博客', exact: true }).click()
    assert.equal(await page.locator('.summary-select-button').innerText(), '第一篇博客')

    await page.setViewportSize({ width: 1440, height: 900 })
    await visit('/')
    await checkSidebar(true)
    const article = '/hello-nuxt-blog.html'
    const views = async () => (await (await page.request.get(base + '/api/posts/hello-nuxt-blog')).json()).data.viewCount
    const before = await views()
    await visit(article)
    assert.equal(await views(), before + 1)
    await visit(article)
    assert.equal(await views(), before + 1)
    await page.route('**/api/posts/*/view', route => route.abort())
    await visit(article)
    await page.locator('.prose-blog .md-editor-code').first().waitFor()
    await checkSidebar(true)
    await page.setViewportSize({ width: 768, height: 900 })
    await checkSidebar(false)
    await page.setViewportSize({ width: 1440, height: 900 })
    await checkSidebar(true)
    await visit('/admin/login')
    await page.locator('input[type=password]').waitFor()
    if (process.env.CI_FIXTURE_PASSWORD) {
      const login = await page.request.post(base + '/api/auth/login', {
        headers: { origin: base },
        data: { username: 'admin', password: process.env.CI_FIXTURE_PASSWORD, admin: true }
      })
      assert.ok(login.ok())
      if (new URL(process.env.DATABASE_URL).pathname === '/blog_ci') {
        await checkDraftUpdates(page)
      }
      await visit('/admin/knowledge?tab=files')
      await page.getByPlaceholder('搜索知识文件').waitFor()
      await visit('/admin/posts')
      await page.locator('.post-admin-page').waitFor()
    }
    console.log('Local page metrics', metrics)
    console.log('Browser checks passed')
  } finally {
    await browser.close()
  }
}

async function checkDraftUpdates(page) {
  // Use the browser's same-origin cookie handling, including Secure cookies on loopback.
  const request = (method, url, data) => page.evaluate(async input => {
    const response = await fetch(input.url, {
      method: input.method, headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input.data)
    })
    return { status: response.status, data: (await response.json()).data }
  }, { method, url, data })
  const endpoint = '/api/admin/posts'
  const draft = { title: '版本检查', content: 'initial', status: 'DRAFT', slug: 'check-' + crypto.randomUUID() }
  const created = await request('POST', endpoint, draft)
  assert.equal(created.status, 200)
  const { id, updatedAt } = created.data
  const url = endpoint + '/' + id
  try {
    const edit = await request('PUT', url, { ...draft, content: 'new body', expectedUpdatedAt: updatedAt })
    assert.equal(edit.status, 200)
    const stale = await request('PATCH', url, { status: 'ARCHIVED', expectedUpdatedAt: updatedAt })
    assert.equal(stale.status, 409)
    const pin = await request('PATCH', url, { isPinned: true, expectedUpdatedAt: edit.data.updatedAt })
    assert.equal(pin.status, 200)
    const saved = (await request('GET', url)).data
    assert.equal(saved.content, 'new body')
    assert.equal(saved.isPinned, true)
    assert.equal(saved.status, 'DRAFT')
  } finally {
    assert.equal((await request('DELETE', url)).status, 200)
  }
}
