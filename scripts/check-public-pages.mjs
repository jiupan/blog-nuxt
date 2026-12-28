// Run only against the local disposable CI fixture. Never repoint an existing server.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'

async function check(port, database, paths) {
  const base = `http://127.0.0.1:${port}`
  const child = spawn(process.execPath, ['.output/server/index.mjs'], {
    windowsHide: true,
    env: {
      ...process.env, DATABASE_URL: database, NITRO_HOST: '127.0.0.1', NITRO_PORT: String(port),
      NUXT_PUBLIC_SITE_URL: base, NUXT_PUBLIC_VITALS_SAMPLE_RATE: '1', NUXT_KNOWLEDGE_WORKER_ENABLED: 'false',
      NUXT_SESSION_PASSWORD: randomBytes(40).toString('hex')
    },
    stdio: ['ignore', 'pipe', 'inherit']
  })
  const exited = once(child, 'exit')
  try {
    await Promise.race([
      once(child.stdout, 'data'),
      exited.then(() => { throw new Error('Server exited before startup') }),
      delay(20000, null, { ref: false }).then(() => { throw new Error('Startup timeout') })
    ])
    for (const [path, status, fragment] of paths) {
      const response = await fetch(base + path, {
        redirect: 'manual', signal: AbortSignal.timeout(30000),
        headers: { accept: path.startsWith('/api/') ? 'application/json' : 'text/html' }
      })
      const body = await response.text()
      console.log(path, response.status, response.headers.get('cache-control'))
      assert.equal(response.status, status, path)
      if (path === '/hello-nuxt-blog') assert.equal(response.headers.get('location'), '/hello-nuxt-blog.html')
      if (fragment) assert.ok(body.includes(fragment), path)
      if (status === 200 && ['/api/posts', '/api/archive', '/api/post-options'].includes(path)) {
        const { items } = JSON.parse(body).data
        assert.ok(items.length > 0)
        for (const item of items) {
          assert.ok(!('content' in item), path)
          if (path === '/api/post-options') assert.deepEqual(Object.keys(item).sort(), ['id', 'title'])
        }
      }
      if (status >= 400) {
        assert.doesNotMatch(response.headers.get('cache-control') || '', /public|s-maxage/)
        // Nitro forces no-cache for 404s. Never allow a shared freshness lifetime.
        assert.match(response.headers.get('cache-control') || '', status === 404 ? /no-cache|no-store/ : /no-store/)
      }
    }
    if (port === 49081 && process.argv.includes('--browser')) {
      const { checkSiteUi } = await import('./check-site-ui.mjs')
      await checkSiteUi(base)
    }
  } finally {
    child.kill()
    await exited
  }
}

const fixture = process.env.DATABASE_URL
assert.ok(fixture && ['localhost', '127.0.0.1'].includes(new URL(fixture).hostname), 'Use a local CI database')
await check(49081, fixture, [
  ['/api/posts', 200], ['/api/archive', 200], ['/api/post-options', 200],
  ['/api/health', 200], ['/', 200, 'hello-nuxt-blog.html'], ['/archive', 200],
  ['/hello-nuxt-blog.html', 200, 'BlogPosting'], ['/hello-nuxt-blog', 301],
  ['/tags', 200, 'property="og:title" content="标签'],
  ['/archive', 200, 'property="og:title" content="文章归档'],
  ['/tools/resume', 200, '示例、保存与隐私'],
  ['/sitemap.xml', 200, '/tools/resume'],
  ['/missing-post.html', 404], ['/api/posts/missing-post.html', 404]
])
await check(49082, 'postgresql://offline@127.0.0.1:1/offline?connect_timeout=1', [
  ['/api/health', 503], ['/api/posts', 503], ['/api/posts/hello-nuxt-blog.html', 503],
  ['/hello-nuxt-blog.html', 503], ['/', 503], ['/archive', 503], ['/tags', 503]
])
