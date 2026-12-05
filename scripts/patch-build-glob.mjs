import { createRequire } from 'node:module'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(resolve(root, 'package.json'))
const adapter = resolve(root, 'scripts/glob-build-compat.cjs')

// Both consumers still require glob 7's callback API. Fail closed if an upstream
// layout changes rather than silently leaving an incompatible build tool.
for (const [name, file] of [['@electron/asar', 'lib/crawlfs.js'], ['rimraf', 'rimraf.js']]) {
  let manifest
  try { manifest = require.resolve(`${name}/package.json`) }
  catch (error) {
    // A root-only install does not include the Desktop packaging workspace.
    if (error.code === 'MODULE_NOT_FOUND') continue
    throw error
  }
  const target = resolve(dirname(manifest), file)
  const source = readFileSync(target, 'utf8')
  const legacy = /require\((['"])glob\1\)/g
  const replacement = "require('./hebri-glob-compat.cjs')"
  if (!legacy.test(source) && !source.includes(replacement)) {
    throw new Error(`Requalify glob compatibility for ${name}: expected import not found`)
  }
  copyFileSync(adapter, resolve(dirname(target), 'hebri-glob-compat.cjs'))
  writeFileSync(target, source.replace(legacy, replacement))
}
