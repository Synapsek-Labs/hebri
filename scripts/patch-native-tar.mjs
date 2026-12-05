import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const adapter = resolve(root, 'scripts/tar-build-compat.cjs')

export function patchNativeTar() {
  const roots = new Set()
  for (const base of [root, resolve(root, 'apps/desktop')]) {
    const require = createRequire(resolve(base, 'package.json'))
    for (const name of ['node-gyp', '@mapbox/node-pre-gyp']) {
      try { roots.add(dirname(require.resolve(`${name}/package.json`))) }
      catch (error) { if (error.code !== 'MODULE_NOT_FOUND') throw error }
    }
  }
  for (const packageRoot of roots) {
    for (const file of ['install.js', 'package.js', 'testpackage.js']) {
      const target = resolve(packageRoot, 'lib', file)
      if (!existsSync(target)) continue
      const source = readFileSync(target, 'utf8')
      if (!source.includes("require('tar')") && !source.includes("require('./hebri-tar-compat.cjs')")) continue
      copyFileSync(adapter, resolve(packageRoot, 'lib/hebri-tar-compat.cjs'))
      writeFileSync(target, source.replaceAll("require('tar')", "require('./hebri-tar-compat.cjs')"))
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) patchNativeTar()
