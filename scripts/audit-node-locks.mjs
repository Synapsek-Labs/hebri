// Run through `npm run audit:all`; audit every independently shipped lockfile.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const npm = process.env.npm_execpath
if (!npm) throw new Error('Run this check with npm run audit:all')
const temporary = mkdtempSync(join(tmpdir(), 'hebri-node-audit-'))
let failed = false
try {
  // npm walks up to a parent lock when a directory has no standard lock filename.
  // Isolate the Nix-only lock so it cannot accidentally audit the app twice.
  for (const [from, to] of [
    ['node-gyp-11-4-0-package.json', 'package.json'],
    ['node-gyp-11-4-0-package-lock.json', 'package-lock.json'],
  ]) writeFileSync(join(temporary, to), readFileSync(join(root, 'nix', from)))
  for (const [label, cwd] of [
    ['workspace', root],
    ['WhatsApp bridge', join(root, 'scripts/whatsapp-bridge')],
    ['Photon sidecar', join(root, 'plugins/platforms/photon/sidecar')],
    ['Nix node-gyp', temporary],
  ]) {
    console.log(`Auditing ${label}`)
    const result = spawnSync(process.execPath, [npm, 'audit', '--package-lock-only', '--audit-level=low'],
      { cwd, encoding: 'utf8', timeout: 90000 })
    process.stdout.write(result.stdout || '')
    process.stderr.write(result.stderr || '')
    if (result.error) console.error(result.error.message)
    if (result.status !== 0) failed = true
  }
} finally {
  // The only deletion target is the absolute, newly created private temp directory.
  if (dirname(temporary) !== resolve(tmpdir())) throw new Error('Unexpected audit temp path')
  rmSync(temporary, { recursive: true, force: true })
}
process.exitCode = failed ? 1 : 0
