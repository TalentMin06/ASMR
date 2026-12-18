import { createServer } from 'node:http'
import { readFile, appendFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { WebSocketServer, WebSocket } from 'ws'
import { Lobby } from './lobby.ts'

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
    if (path.startsWith('/music/') && file.endsWith('.mp3')) {
      res.setHeader('Accept-Ranges', 'bytes')
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '')
      if (range) {
        const start = Number(range[1])
        const end = Math.min(body.length - 1, range[2] ? Number(range[2]) : Infinity)
        if (start > end) {
          res.writeHead(416, { 'Content-Range': 'bytes */' + body.length }).end()
          return
        }
        res.writeHead(206, {
          'Content-Type': 'audio/mpeg',
          'Content-Length': end - start + 1,
          'Content-Range': `bytes ${start}-${end}/${body.length}`,
        }).end(body.subarray(start, end + 1))
        return
      }
    }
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
const lobby = new Lobby((from, who) => {
  const line = JSON.stringify({ time: new Date().toISOString(), from, who }) + '\n'
  return appendFile(process.env.REPORT_FILE || 'reports.log', line, { mode: 0o600 })
})
const alive = new WeakSet<WebSocket>()
sockets.on('connection', (ws) => {
  const client = lobby.connect(
    (data) => {
      if (ws.bufferedAmount > 256000) ws.terminate()
      else if (ws.readyState === WebSocket.OPEN) ws.send(data)
    },
    (code, reason) => ws.close(code, reason),
  )
  alive.add(ws)
  ws.on('pong', () => alive.add(ws))
  ws.on('error', () => ws.terminate())
  ws.on('message', (data, binary) => {
    if (!binary && ws.readyState === WebSocket.OPEN) client.receive(data.toString())
  })
  ws.on('close', client.disconnect)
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
}, 10000)
const port = Number(process.env.PORT || 5173)
http.listen(port, process.env.HOST || '0.0.0.0', () => {
  const address = http.address()
  if (address && typeof address !== 'string') console.log('Capybara Onsen listening on', address.port)
})
