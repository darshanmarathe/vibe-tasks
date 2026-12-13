import { execSync, spawnSync } from 'child_process'
import { copyFileSync, mkdirSync, existsSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { createRequire } from 'module'
import os from 'os'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const distElectron = join(root, 'dist-electron')

const require = createRequire(import.meta.url)
const pkg = require(join(root, 'package.json'))

let platform = process.argv[2] || 'current'
const version = pkg.version

const targets = {
  win: '--win --x64',
  'win-portable': '--win --x64 --config electron-builder.portable.yml',
  mac: '--mac --x64 --arm64',
  'mac-portable': '--mac --x64 --arm64 --config electron-builder.portable.mac.yml',
  linux: '--linux --x64',
  'linux-portable': '--linux --x64',
  all: '--win --mac --linux --x64',
  current: process.platform === 'win32' ? '--win --x64' : process.platform === 'darwin' ? '--mac --x64,arm64' : '--linux --x64',
}

// portable alias for backward compatibility
if (platform === 'portable') {
  platform = 'win-portable'
}

const target = targets[platform]
if (!target) {
  console.error(`Unknown platform: ${platform}. Use: win, mac, linux, all, or omit for current OS.`)
  process.exit(1)
}

console.log(`\n  Building Vibe Tasks v${version}`)
console.log(`  Platform target(s): ${platform}\n`)

// Step 0: Download draw.io webapp
console.log('[0/4] Downloading draw.io webapp...')
execSync('node scripts/download-drawio.mjs', { cwd: root, stdio: 'inherit' })

// Step 1: Vite build (renderer + electron main process)
console.log('[1/4] Building app with Vite...')
execSync('npx vite build', { cwd: root, stdio: 'inherit' })

// Step 2: Copy preload & HTML files to dist-electron
console.log('[2/4] Copying preload & asset files...')
const filesToCopy = ['preload.cjs', 'pomodoroPreload.cjs', 'pomodoro.html', 'focusPreload.cjs', 'focus.html', 'splash.html']
for (const file of filesToCopy) {
  const src = join(root, 'electron', file)
  const dest = join(distElectron, file)
  if (!existsSync(src)) {
    console.warn(`  Warning: ${src} not found, skipping.`)
    continue
  }
  copyFileSync(src, dest)
  console.log(`  Copied: ${file}`)
}

// Pre-extract winCodeSign to avoid 7za symlink errors on Windows.
// The archive contains macOS symlinks that require admin/Developer Mode to create.
// We extract with `-snl-` (do not restore symlinks) straight into the folder
// app-builder uses as its cache marker: <cache>/winCodeSign/winCodeSign-2.6.0.
const WIN_CODE_SIGN_VERSION = '2.6.0'
const WIN_CODE_SIGN_DIR = `winCodeSign-${WIN_CODE_SIGN_VERSION}`

function getWinCodeSignCacheDir() {
  const localAppData = process.env.LOCALAPPDATA || join(os.homedir(), 'AppData', 'Local')
  return join(localAppData, 'electron-builder', 'Cache', 'winCodeSign')
}

function getSevenZipPath() {
  return join(root, 'node_modules', '7zip-bin', 'win', 'x64', '7za.exe')
}

function findWinCodeSignArchive(cacheDir) {
  let entries
  try {
    entries = readdirSync(cacheDir)
  } catch {
    return null
  }
  // Prefer the canonical name, then reuse leftovers from a previous failed run.
  const candidates = entries
    .filter((entry) => entry.endsWith('.7z'))
    .map((entry) => join(cacheDir, entry))
    .filter((file) => {
      try {
        return statSync(file).size > 5_000_000
      } catch {
        return false
      }
    })
  candidates.sort((a, b) => {
    const aCanonical = a.endsWith(`${WIN_CODE_SIGN_DIR}.7z`) ? 0 : 1
    const bCanonical = b.endsWith(`${WIN_CODE_SIGN_DIR}.7z`) ? 0 : 1
    return aCanonical - bCanonical
  })
  return candidates[0] || null
}

async function downloadWinCodeSign(dest) {
  const base =
    process.env.ELECTRON_BUILDER_BINARIES_MIRROR ||
    process.env.npm_config_electron_builder_binaries_mirror ||
    process.env.NPM_CONFIG_ELECTRON_BUILDER_BINARIES_MIRROR ||
    'https://github.com/electron-userland/electron-builder-binaries/releases/download/'
  const release =
    process.env.ELECTRON_BUILDER_BINARIES_CUSTOM_DIR ||
    process.env.NPM_CONFIG_ELECTRON_BUILDER_BINARIES_CUSTOM_DIR ||
    WIN_CODE_SIGN_DIR
  const url = `${base.replace(/\/?$/, '/')}${release}/${WIN_CODE_SIGN_DIR}.7z`

  console.log(`  Downloading winCodeSign toolset from ${url}`)
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    writeFileSync(dest, Buffer.from(await response.arrayBuffer()))
    return true
  } catch (error) {
    console.warn(`  Warning: could not download winCodeSign (${error.message}).`)
    return false
  }
}

async function preExtractWinCodeSign() {
  if (process.platform !== 'win32') return

  const cacheDir = getWinCodeSignCacheDir()
  const extractDir = join(cacheDir, WIN_CODE_SIGN_DIR)
  const sevenZipPath = getSevenZipPath()

  if (!existsSync(sevenZipPath)) return

  // app-builder only checks that this directory exists, so only create it on success.
  if (existsSync(extractDir) && readdirSync(extractDir).length > 0) return

  mkdirSync(cacheDir, { recursive: true })

  let archivePath = findWinCodeSignArchive(cacheDir)
  if (!archivePath) {
    archivePath = join(cacheDir, `${WIN_CODE_SIGN_DIR}.7z`)
    if (!existsSync(archivePath) && !(await downloadWinCodeSign(archivePath))) return
  }

  const tempDir = join(cacheDir, `${WIN_CODE_SIGN_DIR}.tmp-${process.pid}`)
  rmSync(tempDir, { recursive: true, force: true })
  mkdirSync(tempDir, { recursive: true })

  console.log('  Pre-extracting winCodeSign toolset...')
  const result = spawnSync(sevenZipPath, ['x', '-snl-', '-bd', archivePath, `-o${tempDir}`], {
    stdio: 'inherit',
    shell: false,
  })

  if (result.status !== 0) {
    rmSync(tempDir, { recursive: true, force: true })
    console.warn(
      '  Warning: could not pre-extract winCodeSign. Enable Windows Developer Mode or run as Administrator.',
    )
    return
  }

  rmSync(extractDir, { recursive: true, force: true })
  renameSync(tempDir, extractDir)
  console.log(`  Pre-extracted winCodeSign to ${extractDir}`)
}

// Step 3: Package with electron-builder
console.log('[3/4] Packaging with electron-builder...')
const hasOwnConfig = target.includes('--config')
const cmd = hasOwnConfig
  ? `npx electron-builder ${target}`
  : `npx electron-builder ${target} --config electron-builder.yml`
await preExtractWinCodeSign()
execSync(cmd, { cwd: root, stdio: 'inherit' })

console.log(`\n  Done! Packages are in the "build" directory.\n`)
