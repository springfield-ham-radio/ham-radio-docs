import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const heroPath = join(root, 'docs/public/landing/landing-radio-hero-1600x1000.png')
const ogPath = join(root, 'docs/public/og.png')
const artifactsDir = process.env.LANDING_DOCS_ARTIFACTS ?? '/opt/cursor/artifacts'

if (!existsSync(heroPath)) {
  console.error('generate-og: missing hero screenshot at', heroPath)
  process.exit(1)
}

const heroBytes = await readFile(heroPath)
const dataUrl = `data:image/png;base64,${heroBytes.toString('base64')}`

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()
await page.setViewportSize({ width: 1200, height: 630 })
await page.setContent(`<!doctype html>
<html><body style="margin:0;background:#111"><img id="hero" src="${dataUrl}" style="width:1200px;height:630px;object-fit:cover;object-position:center top" alt="" /></body></html>`)
await page.waitForFunction(() => {
  const img = document.getElementById('hero')
  return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0
})
await page.waitForTimeout(300)
await page.screenshot({ path: ogPath, type: 'png' })

const variance = await page.evaluate(() => {
  const img = document.getElementById('hero')
  if (!(img instanceof HTMLImageElement)) return 0
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 32
  const ctx = canvas.getContext('2d')
  if (!ctx) return 0
  ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, 0, 0, 32, 32)
  const { data } = ctx.getImageData(0, 0, 32, 32)
  let sum = 0
  let sumSq = 0
  const n = data.length / 4
  for (let i = 0; i < data.length; i += 4) {
    const lum = data[i] + data[i + 1] + data[i + 2]
    sum += lum
    sumSq += lum * lum
  }
  const mean = sum / n
  const variance = sumSq / n - mean * mean
  return Math.sqrt(Math.max(variance, 0))
})

await browser.close()

if (variance < 8) {
  console.error('generate-og: output looks flat (luminance stdev', variance, ')')
  process.exit(1)
}

console.log('Wrote', ogPath, `(luminance stdev ${variance.toFixed(1)})`)
console.log('Copy og to artifacts manually after build if needed:', join(artifactsDir, 'og.png'))