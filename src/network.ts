import type { Command, Event } from '../shared/world'
export class Connection {
  private ws?: WebSocket
  private retry = 0
  private token = ''
  private attempts = 0
  private invite?: string
  onEvent: (e: Event) => void = () => {}
  onDisconnect: (error?: string) => void = () => {}
  getHat = () => 0
  connect(invite?: string) {
    this.close()
    if (this.invite !== invite) {
      this.attempts = 0
      this.token = ''
      this.invite = invite
    }
    const ws = (this.ws = new WebSocket(
      (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/live',
    ))
    ws.onopen = () => {
      if (ws === this.ws)
        ws.send(JSON.stringify({ type: 'join', hat: this.getHat(), token: this.token, invite }))
    }
    ws.onmessage = ({ data }) => {
      if (ws !== this.ws) return
      const e: Event = JSON.parse(data)
      if (e.type === 'welcome') {
        this.token = e.token
        this.attempts = 0
      }
      this.onEvent(e)
    }
    ws.onclose = ({ code }) => {
      if (ws !== this.ws) return
      if (code === 4400 || code === 4409) {
        this.onDisconnect(code === 4409 ? 'Room full' : 'Invalid link')
        return
      }
      this.onDisconnect()
      this.retry = window.setTimeout(
        () => this.connect(invite),
        Math.min(8000, 650 * 2 ** this.attempts++),
      )
    }
  }
  send(c: Command) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(c))
  }
  close() {
    clearTimeout(this.retry)
    const ws = this.ws
    this.ws = undefined
    ws?.close()
  }
}
