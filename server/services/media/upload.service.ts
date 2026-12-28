import { createHash, randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { updateGalleryMetadata } from './gallery-metadata'
import { invalidateMemeIndex } from './meme-index'
import { warmPreviews } from './previews'
import { badRequest } from '../../utils/api-error'
import { resolveUploadRoot, toUploadUrl } from './path-safety'
import { normalizeSlug } from '../../utils/slug'
import { getAnimatedAvatarCompression } from '../settings/settings.service'

const maxUploadSize = 50 * 1024 * 1024
const maxAvatarVideoSize = 5 * 1024 * 1024
const maxInputPixels = 40_000_000
const maxAnimatedAvatarPixels = 80_000_000
const allowedFormats = new Set(['jpeg', 'png', 'webp'])
const memeFormats = new Set(['jpeg', 'png', 'webp', 'gif'])
const unsafeSvgPattern = /<\s*(?:script|foreignobject|iframe|object|embed|link|style)\b|(?:\s|<)on[a-z]+\s*=|javascript:/i

export type UploadPurpose = 'image' | 'cover' | 'favicon' | 'meme' | 'avatar'

export type UploadedImage = {
  url: string
  mediaType?: 'image' | 'video'
}

export function parseUploadPurpose(value: unknown): UploadPurpose {
  if (value === 'favicon') return 'favicon'
  if (value === 'meme') return 'meme'
  if (value === 'cover') return 'cover'
  if (value === 'avatar') return 'avatar'
  return 'image'
}

export async function uploadImage(input: Buffer, purpose: UploadPurpose, memeGroup?: string, sourceName?: string): Promise<UploadedImage> {
  if (!input.byteLength) {
    throw badRequest('请选择要上传的图片')
  }

  if (input.byteLength > maxUploadSize) {
    throw badRequest('原图不能超过 50MB')
  }

  const config = useRuntimeConfig()
  const uploadRoot = resolveUploadRoot(config.uploadDir)
  const now = new Date()
  const year = String(now.getFullYear())
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const isMeme = purpose === 'meme'
  const isCover = purpose === 'cover'
  const avatarVideo = purpose === 'avatar' ? detectAvatarVideo(input) : null
  if (avatarVideo && input.byteLength > maxAvatarVideoSize) {
    throw badRequest('头像视频不能超过 5MB')
  }
  const output = avatarVideo ? { data: input, extension: avatarVideo.extension } : await optimizeImage(input, purpose)
  const originalBase =
    sourceName
      ?.split(/[\\/]/)
      .pop()
      ?.replace(/\.[^.]*$/, '') || 'image'
  const prefix = normalizeSlug(originalBase).slice(0, 48) || 'image'
  const filename = sourceName
    ? `${prefix}-${createHash('sha256').update(output.data).digest('hex')}${output.extension}`
    : `${randomUUID()}${output.extension}`
  const groupDir = isMeme && memeGroup ? `${validateMemeGroupId(memeGroup)}/` : ''
  const relativeDir = isMeme ? `memes/${groupDir}${year}/${month}` : isCover ? `covers/${year}/${month}` : purpose === 'avatar' ? `avatars/${year}/${month}` : `${year}/${month}`
  const relativePath = `${relativeDir}/${filename}`

  await mkdir(join(uploadRoot, relativeDir), { recursive: true })
  let existed = false
  if (sourceName) {
    // Content-addressed Agent uploads are safe to retry and never overwrite an existing file.
    await writeFile(join(uploadRoot, relativePath), output.data, { flag: 'wx' }).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== 'EEXIST') throw error
        existed = true
      }
    )
  } else await writeFile(join(uploadRoot, relativePath), output.data)

  if (purpose === 'cover' && !existed) await updateGalleryMetadata([relativePath], { inRandomPool: false })
  if (isMeme) invalidateMemeIndex()
  if (!existed && (isCover || isMeme || purpose === 'image')) {
    await warmPreviews(uploadRoot, join(uploadRoot, relativePath), isMeme)
  }

  return {
    url: toUploadUrl(relativePath),
    mediaType: avatarVideo ? 'video' : 'image'
  }
}

function validateMemeGroupId(value: string) {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(value)) {
    throw badRequest('表情包分组不合法')
  }
  return value
}

async function optimizeImage(input: Buffer, purpose: UploadPurpose) {
  if (purpose === 'favicon' && isSvg(input)) {
    const svg = normalizeSvg(input.toString('utf8'))
    if (unsafeSvgPattern.test(svg)) {
      throw badRequest('SVG 不能包含脚本、事件或外部可执行内容')
    }

    return {
      data: Buffer.from(svg.trim()),
      extension: '.svg'
    }
  }

  const image = sharp(input, { limitInputPixels: maxInputPixels })
  const metadata = await image.metadata().catch(() => null)
  const format = metadata?.format || ''
  const allowed = purpose === 'meme' ? memeFormats : allowedFormats

  if (!format || !allowed.has(format) || !metadata?.width || !metadata.height) {
    throw badRequest(purpose === 'meme' ? '表情包只支持 jpg/png/webp/gif 图片' : purpose === 'favicon' ? 'Favicon 只支持 jpg/png/webp/svg 图片' : purpose === 'avatar' ? '作者头像只支持 jpg/png/webp/mp4/webm' : '只支持 jpg/png/webp 图片')
  }

  if (purpose === 'meme' && format === 'gif') {
    return {
      data: input,
      extension: '.gif'
    }
  }

  const frames = metadata.pages ?? 1
  const animated = purpose !== 'favicon' && format === 'webp' && frames > 1
  const animatedAvatar = animated && purpose === 'avatar'
  const pixelLimit = animatedAvatar ? maxAnimatedAvatarPixels : maxInputPixels
  if (animated && metadata.width * metadata.height * frames > pixelLimit) {
    throw badRequest(`动图所有帧合计不能超过 ${pixelLimit / 10_000} 万像素，请缩小尺寸或减少帧数后重试`)
  }

  // Sharp applies the pixel limit to the stacked image when all frames are loaded.
  const avatarCompression = animatedAvatar ? await getAnimatedAvatarCompression() : undefined
  const transformer = sharp(input, { limitInputPixels: pixelLimit, animated })
  const squareLimit = avatarCompression?.maxEdge ?? (purpose === 'favicon' ? 512 : undefined)

  try {
    if (!animated) {
      transformer.rotate()
    } else if (metadata.orientation && metadata.orientation > 1 && metadata.orientation <= 8) {
      // Preserve orientation without rotating the stacked frames or copying the rest of the EXIF data.
      transformer.withExif({ IFD0: { Orientation: String(metadata.orientation) } })
    }

    transformer.resize({
      width: squareLimit ?? 1600,
      height: squareLimit,
      fit: 'inside',
      withoutEnlargement: true
    })

    if (purpose === 'favicon') {
      return {
        data: await transformer
          .png({ compressionLevel: 9, quality: 85 })
          .toBuffer(),
        extension: '.png'
      }
    }

    return {
      data: await transformer
        .webp({ quality: avatarCompression?.quality ?? (purpose === 'meme' ? 86 : 80), effort: 4 })
        .toBuffer(),
      extension: '.webp'
    }
  } catch {
    throw badRequest('图片处理失败，请换一张图片重试')
  }
}

function detectAvatarVideo(input: Buffer) {
  if (input.length >= 12 && input.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brands = input.subarray(8, Math.min(input.length, 40)).toString('ascii')
    if (/(?:isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV|dash)/.test(brands)) {
      return { extension: '.mp4' as const }
    }
  }
  if (input.length >= 4 && input[0] === 0x1a && input[1] === 0x45 && input[2] === 0xdf && input[3] === 0xa3) {
    const header = input.subarray(0, Math.min(input.length, 4096)).toString('latin1').toLowerCase()
    if (header.includes('webm')) return { extension: '.webm' as const }
  }
  return null
}

function isSvg(input: Buffer) {
  const head = input.subarray(0, 512).toString('utf8').trimStart()
  return head.startsWith('<svg') || head.startsWith('<?xml') && head.includes('<svg')
}

function normalizeSvg(input: string) {
  let svg = input.trim()
  svg = svg.replace(/<path\b(?=[^>]*\bfill=(["'])#fff(?:fff)?\1)(?=[^>]*\btransform=(["'])translate\(0,0\)\2)[^>]*\/>\s*/gi, '')

  const svgTag = svg.match(/<svg\b[^>]*>/i)?.[0]
  if (svgTag && !/\bviewBox=/i.test(svgTag)) {
    const width = Number(svgTag.match(/\bwidth=(["'])(\d+(?:\.\d+)?)\1/i)?.[2])
    const height = Number(svgTag.match(/\bheight=(["'])(\d+(?:\.\d+)?)\1/i)?.[2])
    if (width > 0 && height > 0) {
      svg = svg.replace(svgTag, svgTag.replace(/>$/, ` viewBox="0 0 ${width} ${height}">`))
    }
  }

  return svg
}
