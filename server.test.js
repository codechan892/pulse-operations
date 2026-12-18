import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

test(
  'server delivers the dashboard and cleaned API only on allowed routes',
  { timeout: 10000 },
  async (t) => {
    // Ask the OS for a free port so this works alongside a running dashboard.
    const child = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, PORT: '0', HOST: '127.0.0.1' },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    t.after(() => child.kill())
    const [line] = await once(child.stdout, 'data')
    const base = line.toString().trim().split(' ')[1]
    const page = await fetch(base)
    assert.match(await page.text(), /Service overview/)
    for (const url of ['/app.js', '/style.css', '/usage.js']) {
      assert.equal((await fetch(base + url)).status, 200)
    }
    const api = await fetch(base + '/api/usage')
    assert.match(api.headers.get('content-type'), /application\/json/)
    const data = await api.json()
    assert.equal(data.rows.length, 239)
    assert.equal(data.services.length, 8)
    assert.equal(data.dates.length, 30)
    assert.equal(
      (await fetch(base + '/api/usage', { method: 'POST' })).status,
      405,
    )
    assert.equal((await fetch(base + '/.git/config')).status, 404)
  },
)
