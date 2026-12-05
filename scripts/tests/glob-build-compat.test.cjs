const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { promisify } = require('node:util')
const glob = require('../glob-build-compat.cjs')
const asar = require('@electron/asar')
const rimraf = require('rimraf')
const temp = require('temp')

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'hebri-glob-test-'))
  t.after(async () => {
    assert.equal(path.dirname(root), path.resolve(os.tmpdir()))
    await fs.rm(root, { recursive: true, force: true })
  })
  return root
}

test('absolute exclusions survive braces in the native root path', async t => {
  const root = path.join(await fixture(t), 'project{one,two}')
  await fs.mkdir(root)
  await fs.writeFile(path.join(root, 'keep.txt'), 'public')
  await fs.writeFile(path.join(root, 'skip.log'), 'synthetic private data')
  const options = { cwd: root, root, ignore: ['/skip.log'] }
  assert.deepEqual(await promisify(glob.glob)('*', options), ['keep.txt'])
  assert.deepEqual(glob.sync('*', options), ['keep.txt'])
})

test('legacy callback receives matching errors', async () => {
  await assert.rejects(promisify(glob)(null, {}), TypeError)
})

test('real ASAR packaging completes and excludes private files', { timeout: 10000 }, async t => {
  const root = await fixture(t)
  const input = path.join(root, 'input')
  await fs.mkdir(path.join(input, 'private'), { recursive: true })
  await fs.writeFile(path.join(input, 'main.js'), 'synthetic app')
  await fs.writeFile(path.join(input, '.keep'), 'hidden public asset')
  await fs.writeFile(path.join(input, 'private', 'key.txt'), 'synthetic secret')
  const archive = path.join(root, 'app.asar')
  await asar.createPackageWithOptions(input, archive, { globOptions: { ignore: ['**/private/**'] } })
  assert.equal(asar.extractFile(archive, 'main.js').toString(), 'synthetic app')
  assert.equal(asar.extractFile(archive, '.keep').toString(), 'hidden public asset')
  assert.ok(!asar.listPackage(archive).some(name => name.includes('private')))
})

test('legacy rimraf globbing deletes only matching disposable files', async t => {
  const root = await fixture(t)
  await fs.writeFile(path.join(root, 'remove.tmp'), 'temporary')
  await fs.writeFile(path.join(root, 'keep.txt'), 'retained')
  await promisify(rimraf)(path.join(root, '*.tmp'))
  assert.deepEqual(await fs.readdir(root), ['keep.txt'])
  await fs.writeFile(path.join(root, 'second.tmp'), 'temporary')
  rimraf.sync(path.join(root, '*.tmp'))
  assert.deepEqual(await fs.readdir(root), ['keep.txt'])
})

test('electron-winstaller temporary directory cleanup still completes', async t => {
  const root = await fixture(t)
  temp.track()
  const created = await promisify(temp.mkdir)({ dir: root, prefix: 'package-' })
  assert.equal(path.dirname(created), root)
  await fs.writeFile(path.join(created, 'payload'), 'synthetic installer data')
  await promisify(temp.cleanup)()
  await assert.rejects(fs.stat(created), { code: 'ENOENT' })
})
