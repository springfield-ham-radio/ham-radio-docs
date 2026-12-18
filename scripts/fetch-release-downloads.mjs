import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outPath = join(root, '.vitepress/data/release.json')

const OWNER = 'springfield-ham-radio'
const REPO = 'ham-radio-ui'
const RELEASES_PAGE = `https://github.com/${OWNER}/${REPO}/releases/latest`
const API_URL = `https://api.github.com/repos/${OWNER}/${REPO}/releases/latest`

/** @typedef {{ shortLabel: string; fileName: string; url: string }} DownloadLink */

/**
 * @param {string} fileName
 * @returns {string}
 */
function shortLabelForAsset(fileName) {
  if (/macOS-Apple-Silicon\.dmg$/i.test(fileName)) return 'Apple Silicon .dmg'
  if (/macOS-Intel\.dmg$/i.test(fileName)) return 'Intel .dmg'
  if (/Windows-x64\.exe$/i.test(fileName)) return '.exe'
  if (/Windows-x64\.msi$/i.test(fileName)) return '.msi'
  if (/Linux-.*\.AppImage$/i.test(fileName)) return 'AppImage'
  if (/Linux-.*\.deb$/i.test(fileName)) return '.deb'
  if (/Linux-.*\.rpm$/i.test(fileName)) return '.rpm'
  return fileName
}

/**
 * @param {Array<{ name: string; browser_download_url: string }>} assets
 * @returns {Record<string, DownloadLink[]>}
 */
function categorizeAssets(assets) {
  const pick = (pattern) => {
    const asset = assets.find((entry) => pattern.test(entry.name))
    if (!asset) return undefined
    return {
      shortLabel: shortLabelForAsset(asset.name),
      fileName: asset.name,
      url: asset.browser_download_url,
    }
  }

  const mac = [pick(/^HamBench-.*-macOS-Apple-Silicon\.dmg$/), pick(/^HamBench-.*-macOS-Intel\.dmg$/)].filter(Boolean)
  const windows = [pick(/^HamBench-.*-Windows-x64\.exe$/), pick(/^HamBench-.*-Windows-x64\.msi$/)].filter(Boolean)
  const linuxX64 = [
    pick(/^HamBench-.*-Linux-x64\.AppImage$/),
    pick(/^HamBench-.*-Linux-x64\.deb$/),
    pick(/^HamBench-.*-Linux-x64\.rpm$/),
  ].filter(Boolean)
  const linuxArm64 = [
    pick(/^HamBench-.*-Linux-arm64\.AppImage$/),
    pick(/^HamBench-.*-Linux-arm64\.deb$/),
    pick(/^HamBench-.*-Linux-arm64\.rpm$/),
  ].filter(Boolean)

  return {
    macOS: mac,
    Windows: windows,
    'Linux x64': linuxX64,
    'Linux ARM64': linuxArm64,
  }
}

/**
 * @param {unknown} payload
 */
function normalizeRelease(payload) {
  if (!payload || typeof payload !== 'object') {
    return { fallback: true, version: null, publishedAt: null, releasesPage: RELEASES_PAGE, groups: {} }
  }

  const tag = typeof payload.tag_name === 'string' ? payload.tag_name : null
  const version = tag?.replace(/^v/, '') ?? null
  const publishedAt = typeof payload.published_at === 'string' ? payload.published_at : null
  const assets = Array.isArray(payload.assets)
    ? payload.assets.filter((entry) => entry && typeof entry.name === 'string' && typeof entry.browser_download_url === 'string')
    : []

  if (!version || assets.length === 0) {
    return { fallback: true, version, publishedAt, releasesPage: RELEASES_PAGE, groups: {} }
  }

  return {
    fallback: false,
    version,
    tagName: tag,
    publishedAt,
    releasesPage: typeof payload.html_url === 'string' ? payload.html_url : RELEASES_PAGE,
    groups: categorizeAssets(assets),
  }
}

async function readExistingRelease() {
  try {
    const text = await readFile(outPath, 'utf8')
    return JSON.parse(text)
  } catch {
    return null
  }
}

async function fetchLatestRelease() {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ham-radio-docs-release-fetch',
  }

  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  }

  try {
    const response = await fetch(API_URL, { headers })

    if (!response.ok) {
      throw new Error(`GitHub API HTTP ${response.status}`)
    }

    return normalizeRelease(await response.json())
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.warn(`fetch-release-downloads: ${message}`)
    return normalizeRelease(null)
  }
}

const fetched = await fetchLatestRelease()
let data = fetched

if (fetched.fallback) {
  const existing = await readExistingRelease()
  if (existing && existing.fallback === false) {
    console.warn('fetch-release-downloads: API unavailable; keeping existing release.json')
    data = existing
  } else {
    console.warn('fetch-release-downloads: using releases page fallback')
  }
}

await mkdir(dirname(outPath), { recursive: true })
await writeFile(outPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
console.log(
  data.fallback
    ? `Wrote fallback release metadata to ${outPath}`
    : `Wrote HamBench ${data.version} (${Object.values(data.groups).flat().length} installer links) to ${outPath}`,
)
