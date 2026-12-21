import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { createReadStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { readFile, appendFile, stat } from 'node:fs/promises'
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
  '.txt': 'text/plain; charset=utf-8',
}
// Serve only the bytes the media element needs. pipeline closes the file when
// the browser cancels an in-flight request during a track change.
async function serveMusic(req: IncomingMessage, res: ServerResponse, file: string) {
  const { size, mtimeMs } = await stat(file)
  const etag = '"' + size + '-' + mtimeMs + '"'
  res.setHeader('Accept-Ranges', 'bytes')
  res.setHeader('Cache-Control', 'private, max-age=3600')
  res.setHeader('ETag', etag)
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304).end()
    return
  }
  const validator = req.headers['if-range']
  const range = (!validator || validator === etag) && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '')
  let start = 0
  let end = size - 1
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
    if (range[1] && range[2]) end = Math.min(end, Number(range[2]))
    if (start > end) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end()
      return
    }
    res.statusCode = 206
    res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
  }
  res.setHeader('Content-Type', 'audio/mpeg')
  res.setHeader('Content-Length', end - start + 1)
  if (req.method === 'HEAD') res.end()
  else await pipeline(createReadStream(file, { start, end }), res)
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
    if (path.startsWith('/music/') && file.endsWith('.mp3')) {
      await serveMusic(req, res, file)
      return
    }
    const body = await readFile(file)
    res
      .writeHead(200, {
        'Content-Type': mime[extname(file)],
        'Cache-Control': path.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'no-cache',
      })
      .end(body)
  } catch {
    if (!res.destroyed && !res.headersSent) res.writeHead(404).end()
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
  if (address && typeof address !== 'string') console.log('Capybara ASMR Space listening on', address.port)
})
