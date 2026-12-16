import { DurableObject } from 'cloudflare:workers'
import { Lobby } from '../server/lobby.ts'

type Env = { ONSEN: DurableObjectNamespace<Onsen> }

// Use the standard WebSocket API while the live simulation is running. The lobby
// stops its clock when the last player leaves, so the object can be evicted.
export class Onsen extends DurableObject<Env> {
  private lobby = new Lobby(async (from, who) => {
    const time = new Date().toISOString()
    await this.ctx.storage.put('report:' + time + ':' + crypto.randomUUID(), { time, from, who })
  })

  fetch() {
    const [client, server] = Object.values(new WebSocketPair())
    server.accept()
    const peer = this.lobby.connect(
      (data) => {
        if (server.readyState !== WebSocket.OPEN) return
        if (server.bufferedAmount > 256000) server.close(1013, 'Slow connection')
        else server.send(data)
      },
      (code, reason) => server.close(code, reason),
    )
    server.addEventListener('message', ({ data }) => {
      if (typeof data === 'string' && server.readyState === WebSocket.OPEN) peer.receive(data)
    })
    server.addEventListener('close', peer.disconnect)
    server.addEventListener('error', peer.disconnect)
    return new Response(null, { status: 101, webSocket: client })
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname === '/healthz') return new Response('ok')
    if (url.pathname !== '/live') return new Response('Not found', { status: 404 })
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return new Response('WebSocket required', { status: 426 })
    const origin = request.headers.get('Origin')
    if (origin && origin !== url.origin) return new Response('Forbidden', { status: 403 })
    // All regions must route friends to the same coordinator. Invite codes stay
    // inside the first frame, outside URLs and HTTP access logs.
    return env.ONSEN.getByName('onsen').fetch(request)
  },
} satisfies ExportedHandler<Env>
