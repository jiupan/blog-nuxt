// Never rewrite externally hosted or signed images.
export function coverSrcset(src: string) {
  if (src === '/images/home-hero-ai.png') {
    return [360, 640, 960, 1600].map(width => '/_ipx/w_' + width + '&f_webp' + src + ' ' + width + 'w').join(', ')
  }
  if (!/^\/uploads\/[^?#,\s]+\.(?:jpe?g|png|webp)$/i.test(src)) return undefined
  return [360, 640, 960].map(width => `${src}?preview=${width} ${width}w`).concat(`${src} 1600w`).join(', ')
}
