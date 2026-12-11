import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

const [binaryArg, probeArg, reportArg] = process.argv.slice(2)
assert.ok(binaryArg && probeArg && reportArg, 'Usage: signed-storage.mjs BINARY PROBE.cjs REPORT.json')
const binary = path.resolve(binaryArg)
const probePath = path.resolve(probeArg)
assert.ok(fs.statSync(binary).isFile() && fs.statSync(probePath).isFile())
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hebri-signed-storage-'))
const env = {}
// Keep macOS HOME so the runner's actual login Keychain remains available.
// All Hebri state lives in the disposable test root. No credential-shaped
// variables or GitHub token are inherited by the application.
for (const name of ['PATH', 'HOME', 'USER', 'LOGNAME', 'TMPDIR', 'TEMP', 'TMP', 'SystemRoot', 'WINDIR', 'COMSPEC', 'PATHEXT', 'DISPLAY', 'DBUS_SESSION_BUS_ADDRESS', 'XDG_RUNTIME_DIR']) {
  if (process.env[name]) env[name] = process.env[name]
}
Object.assign(env, {
  HERMES_HOME: path.join(root, 'hebri'), HEBRI_HOME: path.join(root, 'hebri'),
  HERMES_SHARED_AUTH_DIR: path.join(root, 'shared-auth'),
  HERMES_DESKTOP_USER_DATA_DIR: path.join(root, 'desktop'),
  HERMES_DESKTOP_CWD: path.join(root, 'workspace'),
  HERMES_DESKTOP_IGNORE_EXISTING: '1', HERMES_DESKTOP_ISOLATED_BACKEND: '1',
  // Skip Python provisioning only. Credential storage and Electron are real.
  HERMES_DESKTOP_BOOT_FAKE: '1', HERMES_REDACT_SECRETS: 'true'
})
for (const name of ['hebri', 'shared-auth', 'desktop', 'workspace']) fs.mkdirSync(path.join(root, name), { mode: 0o700 })
const results = []

for (const phase of ['write', 'read-and-rotate', 'verify-rotation']) {
  const child = spawn(binary, ['--inspect=127.0.0.1:0'], { env, cwd: path.join(root, 'workspace'), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
  let socket
  try {
    const endpoint = await new Promise((resolve, reject) => {
      let pending = ''
      const timer = setTimeout(() => reject(new Error('Signed app inspector did not become ready')), 45000)
      child.once('error', error => { clearTimeout(timer); reject(error) })
      child.once('exit', code => { clearTimeout(timer); reject(new Error(`Signed app exited before inspector: ${code}`)) })
      child.stdout.resume()
      child.stderr.on('data', data => {
        pending = (pending + data.toString()).slice(-12000)
        const match = pending.match(/Debugger listening on (ws:\/\/127\.0\.0\.1:\d+\/[a-z0-9-]+)/)
        if (match) { clearTimeout(timer); resolve(match[1]) }
      })
    })
    socket = new WebSocket(endpoint)
    await Promise.race([once(socket, 'open'), new Promise((_, reject) => setTimeout(() => reject(new Error('Inspector connection timeout')), 15000).unref())])
    let id = 0
    const call = (method, params) => new Promise((resolve, reject) => {
      const requestId = ++id
      const timer = setTimeout(() => { socket.removeEventListener('message', handler); reject(new Error(`Timed out: ${method}`)) }, 45000)
      const handler = event => {
        const message = JSON.parse(event.data)
        if (message.id !== requestId) return
        clearTimeout(timer)
        socket.removeEventListener('message', handler)
        if (message.error) reject(new Error(message.error.message))
        else if (message.result?.exceptionDetails) reject(new Error(message.result.exceptionDetails.exception?.description || 'Probe exception'))
        else resolve(message.result)
      }
      socket.addEventListener('message', handler)
      socket.send(JSON.stringify({ id: requestId, method, params }))
    })
    // The inspector can accept commands before Node's timers are initialized.
    // Poll from the host so qualification never schedules timers during bootstrap.
    const readinessDeadline = Date.now() + 45000
    let ready = false
    while (Date.now() < readinessDeadline) {
      const readiness = await call('Runtime.evaluate', {
        expression: `(() => {
          try {
            if (typeof process.execPath !== 'string' || typeof process.getBuiltinModule !== 'function') return false;
            const req = process.getBuiltinModule('module').createRequire(${JSON.stringify(binary)});
            const electron = req('electron');
            if (!electron.app?.isReady()) return false;
            globalThis.__hebriQualificationRequire = req;
            return true;
          } catch { return false; }
        })()`, returnByValue: true
      })
      if (readiness.result.value === true) { ready = true; break }
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    assert.ok(ready, 'Signed Electron app did not become ready')
    const result = await call('Runtime.evaluate', {
      expression: `globalThis.__hebriStorageQualification = (async () => {
        const req = globalThis.__hebriQualificationRequire;
        const electron = req('electron');
        const { app, safeStorage } = electron;
        await app.whenReady();
        if (!app.isPackaged) throw new Error('Expected packaged application');
        const result = req(${JSON.stringify(probePath)}).probe(safeStorage, ${JSON.stringify(root)}, ${JSON.stringify(phase)});
        return { ...result, version: app.getVersion(), packaged: app.isPackaged, platform: process.platform, arch: process.arch };
      })()`, awaitPromise: true, returnByValue: true
    })
    assert.equal(result.result.value.version, '0.17.36')
    results.push(result.result.value)
    // Let the real app shut down normally, then start a genuinely new process.
    await call('Runtime.evaluate', { expression: "setTimeout(() => globalThis.__hebriQualificationRequire('electron').app.quit(), 100); true", returnByValue: true })
    socket.close()
    socket = null
    await Promise.race([once(child, 'exit'), new Promise((_, reject) => setTimeout(() => reject(new Error('App did not quit')), 15000).unref())])
  } finally {
    socket?.close()
    if (child.exitCode === null) child.kill()
  }
}
const report = { version: '0.17.36', realOsStorage: true, mockKeychain: false, pythonBootstrapSkipped: true, syntheticCredentialsOnly: true, results }
fs.writeFileSync(path.resolve(reportArg), JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify(report, null, 2))
