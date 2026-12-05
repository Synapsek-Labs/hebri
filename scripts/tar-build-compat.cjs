// Build-tool API adapter only. All archive parsing and containment checks remain
// in patched node-tar 8. This preserves the old Node stream/callback interfaces
// used by node-gyp and node-pre-gyp until those projects adopt tar 8 themselves.
const tar = require('tar')
const { PassThrough, Writable, Readable } = require('node:stream')

function options(value = {}) {
  const result = { ...value }
  if (result.onentry && !result.onEntry) result.onEntry = result.onentry
  delete result.onentry
  return result
}

function extract(value = {}, files, callback) {
  if (typeof files === 'function') { callback = files; files = undefined }
  const opts = options(value)
  if (opts.file || opts.input) {
    const task = tar.extract(opts, files)
    if (callback) task.then(() => callback(), callback)
    return task
  }
  const input = new PassThrough()
  let output
  const task = tar.extract({ ...opts, input }, files)
  output = new Writable({
    write(chunk, encoding, done) { input.write(chunk, encoding, done) },
    final(done) { input.end(); task.then(() => done(), done) },
    destroy(error, done) { input.destroy(error); done(error) },
  })
  // A parser failure must stop the producer and surface through pipeline/error.
  task.catch(error => output.destroy(error))
  return output
}

function create(value = {}, files, callback) {
  const result = tar.create(options(value), files)
  if (value.file) {
    if (callback) result.then(() => callback(), callback)
    return result
  }
  return Readable.fromWeb(result)
}

module.exports = { ...tar, extract, x: extract, create, c: create }
