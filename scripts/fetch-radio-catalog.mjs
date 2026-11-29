import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outPath = join(root, '.vitepress/data/radio-catalog.json')

const CATALOG_URL = 'https://springfield-ham-radio.github.io/radio-module-catalog/catalog.json'
const CATALOG_GITHUB =
  'https://raw.githubusercontent.com/springfield-ham-radio/radio-module-catalog/main/catalog.json'

/**
 * @param {{ id: string; package?: string }} module
 */
function repoForModule(module) {
  if (module.id.startsWith('baofeng')) return 'radio-module-baofeng'
  if (module.id.startsWith('kenwood')) return 'radio-module-kenwood'
  const pkg = typeof module.package === 'string' ? module.package : ''
  const match = pkg.match(/radio-module-([a-z0-9-]+?)(?:-[a-z0-9-]+)?$/i)
  if (match) {
    const segment = match[1].toLowerCase()
    if (segment === 'baofeng' || segment === 'kenwood') return `radio-module-${segment}`
  }
  return null
}

/**
 * @param {unknown} config
 * @returns {string[]}
 */
function tagsFromDriverConfig(config) {
  if (!config || typeof config !== 'object') return []

  const caps = /** @type {Record<string, boolean>} */ (config.capabilities ?? {})
  const tags = []

  if (caps.memoryRead || caps.memoryWrite) tags.push('Memory')
  if (caps.channelProgramming) tags.push('Channels')
  if (caps.settingsProgramming) tags.push('Settings')
  if (caps.liveControl || config.cat) tags.push('CAT')
  if (config.aprs || caps.aprsReceive || caps.aprsSend) tags.push('APRS/KISS')

  return [...new Set(tags)]
}

/**
 * @param {Array<Record<string, unknown>>} modules
 */
async function enrichModules(modules) {
  const radios = []

  for (const module of modules) {
    const manufacturer = typeof module.manufacturer === 'string' ? module.manufacturer : 'Unknown'
    const model =
      typeof module.name === 'string'
        ? module.name
        : typeof module.id === 'string'
          ? module.id
          : 'Radio'
    const description = typeof module.description === 'string' ? module.description : undefined
    const driverVersion = typeof module.version === 'string' ? module.version : null
    const tier = typeof module.tier === 'string' ? module.tier : undefined

    let tags = []
    const repo = repoForModule(/** @type {{ id: string; package?: string }} */ (module))
    const configPath = typeof module.config === 'string' ? module.config : null

    if (repo && configPath) {
      const configUrl = `https://raw.githubusercontent.com/springfield-ham-radio/${repo}/main/${configPath}`
      try {
        const response = await fetch(configUrl, {
          headers: { Accept: 'application/json', 'User-Agent': 'ham-radio-docs-catalog-fetch' },
        })
        if (response.ok) {
          tags = tagsFromDriverConfig(await response.json())
        } else {
          console.warn(`fetch-radio-catalog: config HTTP ${response.status} for ${module.id}`)
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        console.warn(`fetch-radio-catalog: config fetch failed for ${module.id}: ${message}`)
      }
    }

    radios.push({
      id: String(module.id ?? model),
      manufacturer,
      model,
      description,
      driverVersion,
      tier,
      tags,
    })
  }

  const byManufacturer = new Map()
  for (const radio of radios) {
    const list = byManufacturer.get(radio.manufacturer) ?? []
    list.push(radio)
    byManufacturer.set(radio.manufacturer, list)
  }

  const manufacturers = [...byManufacturer.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, items]) => ({
      name,
      radios: items.sort((a, b) => a.model.localeCompare(b.model)),
    }))

  return { manufacturers, radioCount: radios.length }
}

async function fetchCatalogJson() {
  const headers = { Accept: 'application/json', 'User-Agent': 'ham-radio-docs-catalog-fetch' }

  for (const url of [CATALOG_URL, CATALOG_GITHUB]) {
    try {
      const response = await fetch(url, { headers })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return { payload: await response.json(), catalogUrl: url }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.warn(`fetch-radio-catalog: ${url}: ${message}`)
    }
  }

  return null
}

async function readExisting() {
  try {
    const text = await readFile(outPath, 'utf8')
    return JSON.parse(text)
  } catch {
    return null
  }
}

const fetched = await fetchCatalogJson()

let data

if (fetched?.payload && Array.isArray(fetched.payload.modules) && fetched.payload.modules.length > 0) {
  const enriched = await enrichModules(fetched.payload.modules)
  data = {
    fallback: false,
    fetchedAt: new Date().toISOString(),
    catalogUrl: fetched.catalogUrl,
    schemaVersion: fetched.payload.schemaVersion ?? null,
    ...enriched,
  }
} else {
  console.warn('fetch-radio-catalog: catalog unavailable; using fallback path')
  data = {
    fallback: true,
    fetchedAt: null,
    catalogUrl: CATALOG_URL,
    schemaVersion: null,
    manufacturers: [],
    radioCount: 0,
  }
}

if (data.fallback) {
  const existing = await readExisting()
  if (existing && existing.fallback === false && Array.isArray(existing.manufacturers)) {
    console.warn('fetch-radio-catalog: keeping existing radio-catalog.json')
    data = existing
  }
}

await mkdir(dirname(outPath), { recursive: true })
await writeFile(outPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
console.log(
  data.fallback
    ? `Wrote fallback radio catalog (${data.radioCount ?? 0} radios) to ${outPath}`
    : `Wrote radio catalog schema ${data.schemaVersion} (${data.radioCount} radios) to ${outPath}`,
)