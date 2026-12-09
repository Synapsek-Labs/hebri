// Callback compatibility for the two legacy build-tool consumers. Matching,
// traversal and ignore enforcement remain entirely in patched node-glob.
// Use the documented unbundled export so matching uses our audited minimatch
// dependency. The prebundled export fails the Windows brace-root exclusion test.
const modern = require('glob/raw')

function options(value) {
  // glob 7 treated backslashes as path separators on Windows.
  return { windowsPathsNoEscape: process.platform === 'win32', ...value }
}

function glob(pattern, value, callback) {
  if (typeof value === 'function') { callback = value; value = {} }
  const task = Promise.resolve().then(() => modern.glob(pattern, options(value)))
  if (callback) { task.then(result => callback(null, result), callback); return }
  return task
}

glob.glob = glob
glob.sync = (pattern, value) => modern.globSync(pattern, options(value))
glob.hasMagic = (pattern, value) => modern.hasMagic(pattern, options(value))
module.exports = glob
