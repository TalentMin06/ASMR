import { createServer } from 'node:http'
import { readFile, appendFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { randomUUID } from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'
import { identity, Room, type Player } from './room.ts'
import { isHat, isInvite, roomSize } from '../shared/world.ts'

const dev = process.argv.includes('--dev')
const vite = dev
  ? await (
      await import('vite')
    ).createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/*.log'] },
      },
      appType: 'spa',
    })
  : null
const mime: Record<string, string> = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.mp3': 'audio/mpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
}
const http = createServer(async (req, res) => {
  if (req.url === '/healthz') {
    res.end('ok')
    return
  }
  if (vite) {
    vite.middlewares(req, res)
    return
  }
  const path = req.url?.split('?')[0] || '/'
  const file = resolve('dist', '.' + (path === '/' ? '/index.html' : path))
  if (!file.startsWith(resolve('dist') + sep) || !mime[extname(file)]) {
    res.writeHead(404).end()
    return
  }
  try {
    const body = await readFile(file)
    res
      .writeHead(200, {
        'Content-Type': mime[extname(file)],
        'Cache-Control': path.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'no-cache',
      })
      .end(body)
  } catch {
    res.writeHead(404).end()
  }
})
const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false })
http.on('upgrade', (req, socket, head) => {
  const origin = req.headers.origin
  const expected = process.env.PUBLIC_ORIGIN
  const allowed = expected ? [expected] : ['https://' + req.headers.host, 'http://' + req.headers.host]
  if (req.url !== '/live' || (origin && !allowed.includes(origin))) {
    socket.destroy()
    return
  }
  sockets.handleUpgrade(req, socket, head, (ws) => sockets.emit('connection', ws))
})
const publicRooms = new Set<Room>()
const privateRooms = new Map<string, Room>()
const sessions = new Map<
  string,
  { user: ReturnType<typeof identity>; room: Room; invite?: string; until: number }
>()
const alive = new WeakSet<WebSocket>()
sockets.on('connection', (ws) => {
  let room: Room,
    player: Player,
    invite: string | undefined,
    token = ''
  let credit = 32,
    last = Date.now()
  const joinLimit = setTimeout(() => ws.terminate(), 10000)
  alive.add(ws)
  ws.on('pong', () => alive.add(ws))
  ws.on('error', () => ws.terminate())
  ws.on('message', (data, binary) => {
    const now = Date.now()
    credit = Math.min(32, credit + (now - last) * 0.02) - 1
    last = now
    if (credit < 0 || binary || ws.readyState !== WebSocket.OPEN) return
    let c
    try {
      c = JSON.parse(data.toString())
    } catch {
      return
    }
    if (player) {
      room.command(player, c)
      return
    }
    if (c?.type !== 'join' || !isHat(c.hat)) return
    clearTimeout(joinLimit)
    if (c.invite !== undefined && !isInvite(c.invite)) {
      ws.close(4400, 'Invalid room link')
      return
    }
    invite = c.invite
    const old = sessions.get(c.token)
    const resume = old && old.invite === invite && old.until > now && old.until < Infinity ? old : null
    if (invite) {
      // One live room per link, even after everyone has left and later returned.
      room = privateRooms.get(invite) ?? new Room()
      if (room.members.size >= roomSize) {
        ws.close(4409, 'This room is full')
        return
      }
      privateRooms.set(invite, room)
    } else {
      room =
        (resume && resume.room.members.size < roomSize
          ? resume.room
          : Array.from(publicRooms).find((r) => r.members.size < roomSize)) ?? new Room()
      publicRooms.add(room)
    }
    const user = resume?.user ?? identity()
    token = resume ? c.token : randomUUID()
    room.report = (from, who) => {
      const line = JSON.stringify({ time: new Date().toISOString(), from, who }) + '\n'
      return appendFile(process.env.REPORT_FILE || 'reports.log', line, { mode: 0o600 })
    }
    sessions.set(token, { user, room, invite, until: Infinity })
    player = room.add(
      c.hat,
      (e) => {
        if (ws.bufferedAmount > 256000) ws.terminate()
        else if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(e))
      },
      user,
    )
    player.send({ type: 'welcome', id: user.id, token })
    room.sync()
  })
  ws.on('close', () => {
    clearTimeout(joinLimit)
    if (!player) return
    room.remove(player)
    sessions.get(token)!.until = Date.now() + 90000
    if (!room.members.size) {
      if (invite) privateRooms.delete(invite)
      else publicRooms.delete(room)
    }
  })
})
setInterval(() => {
  for (const ws of sockets.clients) {
    if (!alive.has(ws)) {
      ws.terminate()
      continue
    }
    alive.delete(ws)
    ws.ping()
  }
  for (const [k, v] of sessions) if (v.until < Date.now()) sessions.delete(k)
}, 10000)
let tick = 0
setInterval(() => {
  tick++
  for (const r of [...publicRooms, ...privateRooms.values()]) {
    r.step(1 / 30)
    if (tick % 2 === 0) r.sync()
  }
}, 1000 / 30)
const port = Number(process.env.PORT || 5173)
http.listen(port, process.env.HOST || '0.0.0.0', () => {
  const address = http.address()
  if (address && typeof address !== 'string') console.log('Capybara Onsen listening on', address.port)
})
