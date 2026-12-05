const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const { Readable } = require('node:stream')
const { pipeline } = require('node:stream/promises')
const tar = require('tar')
const compat = require('../tar-build-compat.cjs')

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'hebri-tar-test-'))
  t.after(async () => {
    assert.equal(path.dirname(root), path.resolve(os.tmpdir()))
    await fs.rm(root, { recursive: true, force: true })
  })
  await fs.mkdir(path.join(root, 'input'))
  await fs.mkdir(path.join(root, 'out'))
  await fs.writeFile(path.join(root, 'input', 'sample.txt'), 'synthetic archive contents')
  return root
}

test('legacy stream finishes only after extraction and calls onentry', async t => {
  const root = await fixture(t)
  const bytes = await new Response(tar.create({ cwd: root, gzip: true }, ['input'])).arrayBuffer()
  const entries = []
  await pipeline(Readable.from([Buffer.from(bytes)]), compat.extract({
    cwd: path.join(root, 'out'), strip: 1, onentry: entry => entries.push(entry.path),
  }))
  assert.equal(await fs.readFile(path.join(root, 'out/sample.txt'), 'utf8'), 'synthetic archive contents')
  assert.ok(entries.some(name => name.endsWith('sample.txt')))
})

test('callback create and file extraction retain filters', async t => {
  const root = await fixture(t)
  const archive = path.join(root, 'test.tgz')
  await new Promise((resolve, reject) => compat.create({cwd: root, file: archive, gzip: true}, ['input'],
    error => error ? reject(error) : resolve()))
  await compat.extract({file: archive, cwd: path.join(root, 'out'), filter: () => false})
  assert.deepEqual(await fs.readdir(path.join(root, 'out')), [])
})

test('invalid archive surfaces an error to pipeline', async t => {
  const root = await fixture(t)
  await assert.rejects(pipeline(Readable.from([Buffer.from('not an archive')]),
    compat.extract({cwd: path.join(root, 'out'), strict: true})))
})

test('archive traversal never writes outside extraction root', async t => {
  const root = await fixture(t)
  // A valid USTAR header containing a hostile path, with a recomputed checksum.
  const header = Buffer.alloc(512)
  header.write('../escaped.txt', 0)
  header.write('0000644\0', 100); header.write('0000000\0', 108); header.write('0000000\0', 116)
  header.write('00000000001\0', 124); header.write('00000000000\0', 136)
  header.fill(32, 148, 156); header.write('0', 156); header.write('ustar\0', 257)
  header.write('00', 263)
  const sum = header.reduce((a, b) => a + b, 0)
  header.write(sum.toString(8).padStart(6, '0') + '\0 ', 148)
  const payload = Buffer.alloc(1536); payload[0] = 65
  try {
    await pipeline(Readable.from([header, payload]), compat.extract({cwd: path.join(root, 'out'), strict: true}))
  } catch (error) {
    assert.ok(error instanceof Error)
  }
  await assert.rejects(fs.stat(path.join(root, 'escaped.txt')), {code: 'ENOENT'})
})
