import { createInterface } from 'node:readline'

const groups = new Map()
for await (const line of createInterface({ input: process.stdin })) {
  const offset = line.indexOf('{"type":"web-vital",')
  if (offset < 0) continue
  try {
    const { page, name, value } = JSON.parse(line.slice(offset))
    if (!['home', 'article', 'list'].includes(page) || !['INP', 'LCP', 'CLS'].includes(name) || !Number.isFinite(value)) continue
    const key = page + '/' + name
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(value)
  } catch { /* Ignore truncated log lines. */ }
}
for (const [metric, values] of groups) {
  values.sort((a, b) => a - b)
  console.log(JSON.stringify({ metric, samples: values.length, p75: values[Math.ceil(values.length * 0.75) - 1] }))
}
