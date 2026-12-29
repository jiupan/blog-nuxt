import { beforeEach, expect, it, vi } from 'vitest'
import { getAdminSettings, saveSettings } from '../server/services/settings/settings.service'

const { setting, gallery } = vi.hoisted(() => ({
  setting: { findMany: vi.fn(), upsert: vi.fn() }, gallery: vi.fn()
}))
vi.mock('../server/utils/prisma', () => ({ prisma: { setting } }))
vi.mock('../server/services/media/gallery-scan', () => ({ listGalleryImages: gallery }))

const key = 'home_hero_fallback_cover'
const url = '/uploads/covers/2026/12/banner.webp'

beforeEach(() => {
  vi.resetAllMocks()
  setting.findMany.mockResolvedValue([])
  gallery.mockResolvedValue([{ url }])
})

it('preserves the built-in image for existing sites and only writes the requested setting', async () => {
  expect((await getAdminSettings())[key]).toBe('')
  for (const value of [url, '']) {
    await saveSettings({ [key]: value })
    expect(setting.upsert).toHaveBeenLastCalledWith({ where: { key }, create: { key, value }, update: { value } })
  }
  expect(setting.upsert).toHaveBeenCalledTimes(2)
  expect(gallery).toHaveBeenCalledTimes(1)
})

it.each([
  'https://outside.example/cover.jpg', '/uploads/../private.png', '/uploads/.previews/x.webp',
  '/uploads/%2e%2e/private.webp', '/uploads/script.svg', '/uploads/gone.webp', url + '?preview=96'
])('does not save missing or invalid images or partially apply other fields: %s', async value => {
  await expect(saveSettings({ [key]: value, site_title: 'unchanged' })).rejects.toThrow()
  expect(setting.upsert).not.toHaveBeenCalled()
})
