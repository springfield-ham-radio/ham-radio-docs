import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outPath = join(root, 'docs/guide/whats-new.md')

const OWNER = 'springfield-ham-radio'
const REPO = 'ham-radio-ui'
const API_URL = `https://api.github.com/repos/${OWNER}/${REPO}/contents/RELEASE_NOTES.md?ref=main`
const RELEASES_PAGE = `https://github.com/${OWNER}/${REPO}/releases`

const VERSION_HEADING = /^## (\d+\.\d+\.\d+) \((\d{4}-\d{2}-\d{2})\)\s*$/
const VERSION_SECTION = /^## \d+\.\d+\.\d+\s*$/m
const PR_SUFFIX = /^(.*)\s+\(#(\d+)\)\s*$/

/**
 * @param {string} text
 */
function parseReleaseNotes(text) {
  /** @type {Array<{ version: string; date: string; bullets: string[] }>} */
  const versions = []
  const lines = text.split(/\r?\n/)
  let index = 0

  while (index < lines.length) {
    const match = VERSION_HEADING.exec(lines[index])
    if (!match) {
      index += 1
      continue
    }

    const version = match[1]
    const date = match[2]
    const bullets = []
    index += 1

    while (index < lines.length && !lines[index].startsWith('## ')) {
      const bulletMatch = /^- (.+)$/.exec(lines[index])
      if (bulletMatch) {
        bullets.push(bulletMatch[1])
      }
      index += 1
    }

    versions.push({ version, date, bullets })
  }

  return versions
}

/**
 * @param {string} text
 */
function escapePlainText(text) {
  /** @type {string[]} */
  const entities = []
  const stashEntity = (value) => {
    const token = `\uE000${entities.length}\uE001`
    entities.push(value)
    return token
  }

  let escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\{\{/g, () => stashEntity('&#123;&#123;'))
    .replace(/\}\}/g, () => stashEntity('&#125;&#125;'))
    .replace(/\\/g, '\\\\')
    .replace(/([ `*_\[()#!|~\]])/g, '\\$1')

  for (let index = 0; index < entities.length; index += 1) {
    escaped = escaped.replaceAll(`\uE000${index}\uE001`, entities[index])
  }

  return escaped
}

/**
 * @param {string} bullet
 */
function renderBullet(bullet) {
  const prMatch = PR_SUFFIX.exec(bullet)
  const body = prMatch ? prMatch[1] : bullet
  const escaped = escapePlainText(body)

  if (prMatch) {
    const prNumber = prMatch[2]
    return `- ${escaped} ([#${prNumber}](https://github.com/${OWNER}/${REPO}/pull/${prNumber}))`
  }

  return `- ${escaped}`
}

/**
 * @param {Array<{ version: string; date: string; bullets: string[] }>} versions
 */
function renderWhatsNewPage(versions) {
  const blocks = versions.map((entry) => {
    const lines = [`## ${entry.version}`, '', entry.date, '']
    for (const bullet of entry.bullets) {
      lines.push(renderBullet(bullet))
    }
    return lines.join('\n')
  })

  return [
    '# What\'s new',
    '',
    'User-facing changes in each HamBench release. Newest first.',
    '',
    blocks.join('\n\n'),
    '',
  ].join('\n')
}

function fallbackPage() {
  return [
    '# What\'s new',
    '',
    `Release notes are not available right now. See [GitHub Releases](${RELEASES_PAGE}).`,
    '',
  ].join('\n')
}

/**
 * @param {string} text
 */
function hasVersionSection(text) {
  return VERSION_SECTION.test(text)
}

async function readExistingPage() {
  try {
    return await readFile(outPath, 'utf8')
  } catch {
    return null
  }
}

async function fetchReleaseNotesRaw() {
  /** @type {Record<string, string>} */
  const headers = {
    Accept: 'application/vnd.github.raw',
    'User-Agent': 'ham-radio-docs-release-notes-fetch',
  }

  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  }

  const response = await fetch(API_URL, { headers })
  if (!response.ok) {
    throw new Error(`GitHub API HTTP ${response.status}`)
  }

  const text = await response.text()
  if (!text.trim()) {
    throw new Error('RELEASE_NOTES.md is empty')
  }

  return text
}

async function main() {
  const existing = await readExistingPage()

  try {
    const raw = await fetchReleaseNotesRaw()
    const versions = parseReleaseNotes(raw)
    if (versions.length === 0) {
      throw new Error('no version sections found in RELEASE_NOTES.md')
    }
    await writeFile(outPath, renderWhatsNewPage(versions), 'utf8')
    console.log(`Wrote ${versions.length} release note versions to ${outPath}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.warn(`fetch-release-notes: ${message}`)

    if (existing && hasVersionSection(existing)) {
      console.warn('fetch-release-notes: keeping existing whats-new.md')
      return
    }

    await writeFile(outPath, fallbackPage(), 'utf8')
    console.warn('fetch-release-notes: wrote fallback whats-new.md')
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isMain) {
  await main()
}
