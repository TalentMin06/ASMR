import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WebSocket } from 'ws'
import type { Avatar, Event } from '../shared/world.ts'

test(
  'real WebSockets exchange deltas, release seats, resume identity and persist reports',
  { timeout: 20000 },
  async (t) => {
    let port = process.env.TEST_WORKER_PORT
    let file: string | undefined
    const origin = port ? 'http://127.0.0.1:' + port : 'https://onsen.example'
    if (!port) {
      file = join(await mkdtemp(join(tmpdir(), 'onsen-')), 'reports.log')
      const server = spawn(process.execPath, ['server/index.ts'], {
        env: {
          ...process.env,
          HOST: '127.0.0.1',
          PORT: '0',
          REPORT_FILE: file,
          PUBLIC_ORIGIN: origin,
        },
      })
      t.after(() => {
        server.kill()
      })
      const [ready] = await once(server.stdout, 'data')
      port = String(ready).trim().split(' ').at(-1)
    } else {
      const health = await fetch(origin + '/healthz')
      assert.equal(await health.text(), 'ok')
      assert.equal((await fetch(origin + '/live')).status, 426)
    }
    const url = 'ws://127.0.0.1:' + port + '/live'
    const bad = new WebSocket(url, { origin: 'https://other.example' })
    await once(bad, 'error')
    async function wait(check: () => boolean) {
      for (let i = 0; i < 200; i++) {
        if (check()) return
        await delay(25)
      }
      throw new Error('Timed out waiting for network state')
    }
    async function connect(token = '', invite?: string) {
      const ws = new WebSocket(url, { origin })
      t.after(() => ws.terminate())
      const users = new Map<string, Avatar>()
      const client = {
        id: '',
        token: '',
        users,
        ws,
        notices: [] as string[],
        send: (cmd: unknown) => ws.send(JSON.stringify(cmd)),
      }
      ws.on('message', (data) => {
        const e: Event = JSON.parse(data.toString())
        if (e.type === 'welcome') {
          client.id = e.id
          client.token = e.token
        }
        if (e.type === 'notice') client.notices.push(e.text)
        if (e.type === 'sync') {
          for (const p of e.players) users.set(p.id, p)
          for (const id of e.removed) users.delete(id)
        }
      })
      await once(ws, 'open')
      client.send({ type: 'join', hat: 0, token, invite })
      await wait(() => users.has(client.id))
      return client
    }
    async function rejected(invite: string, code: number) {
      const ws = new WebSocket(url, { origin })
      t.after(() => ws.terminate())
      await once(ws, 'open')
      const closed = once(ws, 'close')
      ws.send(JSON.stringify({ type: 'join', hat: 0, invite }))
      assert.equal((await closed)[0], code)
    }
    const code = 'a'.repeat(32)
    const friend = await connect('', code)
    const second = await connect('', code)
    await wait(() => friend.users.has(second.id))
    second.ws.terminate()
    await wait(() => friend.users.size === 1)
    const rejoined = await connect(second.token, code)
    assert.equal(rejoined.id, second.id)
    const stranger = await connect('', 'b'.repeat(32))
    for (let i = 2; i < 10; i++) await connect('', code)
    await wait(() => friend.users.size === 10)
    assert.equal(stranger.users.size, 1)
    await rejected(code, 4409)
    await rejected('invalid', 4400)
    await rejected('', 4400)
    const a = await connect(),
      b = await connect()
    assert.notEqual(a.id, b.id)
    assert.equal(b.users.size, 2)
    assert.equal(friend.users.size, 10)
    assert.equal(stranger.users.size, 1)
    a.send({ type: 'soak', seat: 'spring3' })
    await wait(() => b.users.get(a.id)?.mode === 'soak')
    b.send({ type: 'report', id: a.id })
    await wait(() => b.notices.includes('Report sent'))
    if (file) assert.equal(JSON.parse(await readFile(file, 'utf8')).who, a.id)
    a.ws.terminate()
    await wait(() => !b.users.has(a.id))
    const back = await connect(a.token)
    assert.equal(a.id, back.id)
    assert.equal(back.users.get(back.id)?.seat, null)
    b.send({ type: 'soak', seat: 'spring3' })
    await wait(() => back.users.get(b.id)?.mode === 'soak')
  },
)
