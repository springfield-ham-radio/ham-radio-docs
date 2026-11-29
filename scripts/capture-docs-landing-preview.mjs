import { copyFile, mkdir } from 'node:fs/promises'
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

/**
 * Capture-only: force eager decode without changing shipped HTML.
 */
async function prepareLandingImages(page) {
  await page.evaluate(() => {
    for (const img of document.querySelectorAll('.hb-landing img')) {
      img.loading = 'eager'
    }
  })

  const count = await page.locator('.hb-landing img').count()

  for (let index = 0; index < count; index += 1) {
    const img = page.locator('.hb-landing img').nth(index)
    await img.scrollIntoViewIfNeeded()
    await page.waitForFunction(
      (i) => {
        const imgs = [...document.querySelectorAll('.hb-landing img')]
        const el = imgs[i]
        return el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0
      },
      index,
      { timeout: 120_000 },
    )
    await delay(250)
  }

  await page
    .waitForFunction(
      () => {
        const dialogs = [...document.querySelectorAll('[role="dialog"]')]
        return dialogs.length === 0
      },
      undefined,
      { timeout: 5000 },
    )
    .catch(() => {})

  await delay(400)
}

async function waitForThemeStyles(page) {
  await page.waitForFunction(
    () => Boolean(getComputedStyle(document.documentElement).getPropertyValue('--vp-c-indigo-1').trim()),
    undefined,
    { timeout: 60_000 },
  )
}

await mkdir(artifactsDir, { recursive: true })

let preview = null

try {
  try {
    await waitForPreview()
  } catch {
    preview = startPreview()
    await waitForPreview()
  }
  const browser = await chromium.launch({ headless: true })

  const shots = [
    { name: 'hambench-landing-desktop-1440', width: 1440, height: 900, colorScheme: 'light' },
    { name: 'hambench-landing-desktop-1440-dark', width: 1440, height: 900, colorScheme: 'dark' },
    { name: 'hambench-landing-mobile-390', width: 390, height: 844, colorScheme: 'light' },
  ]

  for (const shot of shots) {
    const context = await browser.newContext({
      viewport: { width: shot.width, height: shot.height },
      colorScheme: shot.colorScheme,
    })

    await context.addInitScript((scheme) => {
      localStorage.setItem('vitepress-theme-appearance', scheme)
    }, shot.colorScheme)

    const page = await context.newPage()
    await page.goto(previewUrl, { waitUntil: 'networkidle', timeout: 120_000 })
    await page.reload({ waitUntil: 'networkidle', timeout: 120_000 })
    await page.waitForSelector('.hb-landing', { timeout: 30_000 })
    await waitForThemeStyles(page)

    if (shot.colorScheme === 'dark') {
      await page.waitForFunction(
        () => document.documentElement.classList.contains('dark'),
        undefined,
        { timeout: 15_000 },
      )
    } else {
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('dark'),
        undefined,
        { timeout: 15_000 },
      )
    }
    await delay(500)

    await prepareLandingImages(page)

    const broken = await page.evaluate(() =>
      [...document.querySelectorAll('.hb-landing img')].filter((img) => img.naturalWidth === 0).length,
    )
    if (broken > 0) {
      throw new Error(`${shot.name}: ${broken} landing image(s) failed to decode`)
    }

    const out = join(artifactsDir, `${shot.name}.png`)
    await page.screenshot({ path: out, fullPage: true })
    console.log('Wrote', out)
    await context.close()
  }

  await browser.close()

  const ogSrc = join(root, 'docs/public/og.png')
  const ogOut = join(artifactsDir, 'og.png')
  await copyFile(ogSrc, ogOut)
  console.log('Wrote', ogOut)
} finally {
  preview?.kill('SIGTERM')
}