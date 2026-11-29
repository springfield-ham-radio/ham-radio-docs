import { existsSync } from 'node:fs'
import { copyFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const heroPath = join(root, 'docs/public/landing/landing-radio-hero-1600x1000.png')
const ogPath = join(root, 'docs/public/og.png')

if (!existsSync(heroPath)) {
  console.error('generate-og: missing hero screenshot at', heroPath)
  process.exit(1)
}

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()
await page.setViewportSize({ width: 1200, height: 630 })
await page.setContent(
  `<!doctype html><html><body style="margin:0;background:#0b1220"><img src="file://${heroPath}" style="width:1200px;height:630px;object-fit:cover;object-position:center top" /></body></html>`,
)
await page.screenshot({ path: ogPath, type: 'png' })
await browser.close()
console.log('Wrote', ogPath)