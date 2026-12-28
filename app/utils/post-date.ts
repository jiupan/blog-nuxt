// IANA Etc/GMT offsets use the opposite sign. Match the archive's fixed UTC+08:00.
export const postTimeZone = 'Etc/GMT-8'

export function formatArchiveDate(value: Date | string) {
  const date = new Date(new Date(value).getTime() + 8 * 3600_000)
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}年${month}月${day}日`
}
