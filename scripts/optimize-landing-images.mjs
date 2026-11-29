import { readdir, stat } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const landingDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs/public/landing')

function run(command, args) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: 'inherit' })
    child.on('close', (code) => resolve(code === 0))
  })
}

const entries = await readdir(landingDir)
const pngs = []

for (const name of entries) {
  if (!name.endsWith('.png')) continue
  const path = join(landingDir, name)
  const info = await stat(path)
  pngs.push({ path, name, size: info.size })
}

import { execFileSync } from 'node:child_process'

let hasPngquant = false
try {
  execFileSync('command', ['-v', 'pngquant'], { stdio: 'ignore' })
  hasPngquant = true
} catch {
  hasPngquant = false
}

if (hasPngquant) {
  for (const file of pngs) {
    const ok = await run('pngquant', ['--force', '--skip-if-larger', '--quality=65-90', '--ext', '.png', file.path])
    if (ok) {
      const after = await stat(file.path)
      console.log(`pngquant ${file.name}: ${Math.round(file.size / 1024)}KiB -> ${Math.round(after.size / 1024)}KiB`)
    }
  }
} else {
  console.log('pngquant not installed; leaving landing PNGs uncompressed')
}