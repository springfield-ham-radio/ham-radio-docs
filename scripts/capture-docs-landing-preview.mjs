import { mkdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const artifactsDir = process.env.LANDING_DOCS_ARTIFACTS ?? '/opt/cursor/artifacts'
const basePath = '/ham-radio-docs/'
const port = Number(process.env.LANDING_PREVIEW_PORT ?? 4173)
const previewUrl = `http://127.0.0.1:${port}${basePath}`

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function startPreview() {
  return spawn('yarn', ['preview', '--host', '127.0.0.1', '--port', String(port)], {
    cwd: root,
    stdio: 'inherit',
    shell: false,
  })
}

async function waitForPreview() {
  for (let attempt = 0; attempt < 45; attempt += 1) {
    try {
      const response = await fetch(previewUrl)
      if (response.ok) return
    } catch {
      /* retry */
    }

    await delay(1000)
  }

  throw new Error(`Preview not ready at ${previewUrl}`)
}

await mkdir(artifactsDir, { recursive: true })

const preview = startPreview()

try {
  await waitForPreview()
  const browser = await chromium.launch({ headless: true })

  const shots = [
    { name: 'hambench-landing-desktop-1440', width: 1440, height: 900 },
    { name: 'hambench-landing-mobile-390', width: 390, height: 844 },
  ]

  for (const shot of shots) {
    const page = await browser.newPage({ viewport: { width: shot.width, height: shot.height } })
    await page.goto(previewUrl, { waitUntil: 'networkidle', timeout: 120_000 })
    await page.waitForSelector('.hb-landing', { timeout: 30_000 })
    const out = join(artifactsDir, `${shot.name}.png`)
    await page.screenshot({ path: out, fullPage: true })
    console.log('Wrote', out)
    await page.close()
  }

  await browser.close()
} finally {
  preview.kill('SIGTERM')
}