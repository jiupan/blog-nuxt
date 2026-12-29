import { moveArrayItem } from '~/utils/reorder'

export function useFooterActions() {
  type FooterActionItem = {
    id: number
    label: string
    to: string
    icon: string
    image: string
    targetBlank: boolean
  }

  const defaultFooterActions =
    '[{"label":"归档","to":"/archive","icon":"i-lucide-archive"},{"label":"我的","to":"/about","icon":"i-lucide-user-round"},{"label":"书签","to":"/link","icon":"i-lucide-link"}]'

  const footerActionIconOptions = [
    { label: 'QQ', name: 'i-simple-icons-qq' },
    { label: '微信', name: 'i-simple-icons-wechat' },
    { label: '新浪微博', name: 'i-simple-icons-sinaweibo' },
    { label: 'GitHub', name: 'i-simple-icons-github' },
    { label: 'Gitee', name: 'i-simple-icons-gitee' },
    { label: '哔哩哔哩', name: 'i-simple-icons-bilibili' },
    { label: '知乎', name: 'i-simple-icons-zhihu' },
    { label: '掘金', name: 'i-simple-icons-juejin' },
    { label: 'CSDN', name: 'i-simple-icons-csdn' },
    { label: 'QQ 空间', name: 'i-simple-icons-qzone' },
    { label: '小红书', name: 'i-simple-icons-xiaohongshu' },
    { label: '豆瓣', name: 'i-simple-icons-douban' },
    { label: '快手', name: 'i-simple-icons-kuaishou' },
    { label: 'DeepSeek', name: 'i-simple-icons-deepseek' },
    { label: '支付宝', name: 'i-simple-icons-alipay' },
    { label: '淘宝', name: 'i-simple-icons-taobao' },
    { label: '阿里巴巴', name: 'i-simple-icons-alibabadotcom' },
    { label: '美团', name: 'i-simple-icons-meituan' },
    { label: '百度', name: 'i-simple-icons-baidu' },
    { label: '字节跳动', name: 'i-simple-icons-bytedance' },
    { label: '阿里云', name: 'i-simple-icons-alibabacloud' },
    { label: '搜狗', name: 'i-simple-icons-sogou' },
    { label: '华为', name: 'i-simple-icons-huawei' },
    { label: '小米', name: 'i-simple-icons-xiaomi' },
    { label: 'OPPO', name: 'i-simple-icons-oppo' },
    { label: 'vivo', name: 'i-simple-icons-vivo' },
    { label: '一加', name: 'i-simple-icons-oneplus' },
    { label: '大疆', name: 'i-simple-icons-dji' },
    { label: '联想', name: 'i-simple-icons-lenovo' },
    { label: '携程 Trip.com', name: 'i-simple-icons-tripdotcom' },
    { label: 'Telegram', name: 'i-simple-icons-telegram' },
    { label: 'X', name: 'i-simple-icons-x' },
    { label: 'Facebook', name: 'i-simple-icons-facebook' },
    { label: 'Instagram', name: 'i-simple-icons-instagram' },
    { label: 'YouTube', name: 'i-simple-icons-youtube' },
    { label: 'TikTok', name: 'i-simple-icons-tiktok' },
    { label: 'Discord', name: 'i-simple-icons-discord' },
    { label: 'LinkedIn', name: 'i-simple-icons-linkedin' },
    { label: 'Gmail', name: 'i-simple-icons-gmail' },
    { label: 'RSS', name: 'i-simple-icons-rss' },
    { label: '网易云音乐', name: 'i-simple-icons-neteasecloudmusic' },
    { label: 'Spotify', name: 'i-simple-icons-spotify' },
    { label: 'Steam', name: 'i-simple-icons-steam' },
    { label: 'WordPress', name: 'i-simple-icons-wordpress' },
    { label: 'Blogger', name: 'i-simple-icons-blogger' },
    { label: 'Medium', name: 'i-simple-icons-medium' },
    { label: 'DEV', name: 'i-simple-icons-devdotto' },
    { label: 'Stack Overflow', name: 'i-simple-icons-stackoverflow' },
    { label: 'GitLab', name: 'i-simple-icons-gitlab' },
    { label: 'npm', name: 'i-simple-icons-npm' },
    { label: 'Docker', name: 'i-simple-icons-docker' },
    { label: 'Linktree', name: 'i-simple-icons-linktree' }
  ]

  const collapsedFooterIconCount = 12

  const footerActionItems = ref<FooterActionItem[]>([])
  const expandedFooterIconItems = ref(new Set<number>())
  const uploadingFooterActionId = ref<number | null>(null)
  const footerImageUploadErrorId = ref<number | null>(null)

  function parseFooterActionItems(value: string): FooterActionItem[] {
    try {
      const parsed = JSON.parse(value || '[]')
      if (!Array.isArray(parsed)) return parseFooterActionItems(defaultFooterActions)
      const items = parsed
        .map((item, index) => ({
          id: Date.now() + index,
          label: String(item?.label || '').trim(),
          to: String(item?.to || '').trim(),
          icon: String(item?.icon || 'i-simple-icons-linktree').trim() || 'i-simple-icons-linktree',
          image: String(item?.image || '').trim(),
          targetBlank: item?.targetBlank === true
        }))
        .filter((item) => item.label)
      return items
    } catch {
      return parseFooterActionItems(defaultFooterActions)
    }
  }

  function moveFooterAction(index: number, direction: -1 | 1) {
    footerActionItems.value = moveArrayItem(footerActionItems.value, index, index + direction)
  }

  function addFooterAction() {
    footerActionItems.value.push({
      id: Date.now(),
      label: '新入口',
      to: '',
      icon: 'i-simple-icons-linktree',
      image: '',
      targetBlank: false
    })
  }

  function visibleFooterActionIcons(itemId: number) {
    return expandedFooterIconItems.value.has(itemId)
      ? footerActionIconOptions
      : footerActionIconOptions.slice(0, collapsedFooterIconCount)
  }

  function toggleFooterIconGrid(itemId: number) {
    const next = new Set(expandedFooterIconItems.value)
    if (next.has(itemId)) next.delete(itemId)
    else next.add(itemId)
    expandedFooterIconItems.value = next
  }

  async function uploadFooterActionImage(event: Event, item: FooterActionItem) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return

    uploadingFooterActionId.value = item.id
    footerImageUploadErrorId.value = null
    try {
      const body = new FormData()
      body.append('file', file)
      const result = await $fetch<{ data: { url: string } }>('/api/admin/upload', {
        method: 'POST',
        body
      })
      item.image = result.data.url
    } catch {
      footerImageUploadErrorId.value = item.id
    } finally {
      uploadingFooterActionId.value = null
      input.value = ''
    }
  }

  function removeFooterAction(index: number) {
    if (footerActionItems.value.length <= 1) return
    footerActionItems.value.splice(index, 1)
  }

  return {
    footerActionIconOptions,
    collapsedFooterIconCount,
    footerActionItems,
    expandedFooterIconItems,
    uploadingFooterActionId,
    footerImageUploadErrorId,
    parseFooterActionItems,
    moveFooterAction,
    addFooterAction,
    visibleFooterActionIcons,
    toggleFooterIconGrid,
    uploadFooterActionImage,
    removeFooterAction
  }
}
