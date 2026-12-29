export type GalleryImage = {
  name: string
  path: string
  url: string
  size: number
  type: string
  collection: 'images' | 'covers' | 'memes'
  memeGroup?: string
  updatedAt: string
  randomEnabled?: boolean
  filename?: string
}

export type MemeGroup = { id: string, name: string }

export type GalleryUsage = {
  posts: Array<{ id: number, title: string, slug: string, use: string }>
  settings: string[]
  bookmarks: Array<{ id: number, title: string }>
}

export type PublicMemeImagePayload = {
  name: string
  url: string
  updatedAt: string
  memeGroup: string | null
}
