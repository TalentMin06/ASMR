import { identity, Room, type Player } from './room.ts'
import { isHat, isInvite, roomSize } from '../shared/world.ts'

type Session = {
  user: ReturnType<typeof identity>
  room: Room
  invite?: string
  until: number
}

// One authority for both transports. Clients only submit commands, never room state.
export class Lobby {
  private publicRooms = new Set<Room>()
  private privateRooms = new Map<string, Room>()
  private sessions = new Map<string, Session>()
  private clock?: ReturnType<typeof setInterval>
  private report: Room['report']

  constructor(report: Room['report']) {
    this.report = report
  }

  private expire() {
    const now = Date.now()
    for (const [key, session] of this.sessions) {
      if (session.until <= now) this.sessions.delete(key)
    }
  }

  private start() {
    if (this.clock !== undefined) return
    this.expire()
    let tick = 0
    this.clock = setInterval(() => {
      tick++
      for (const room of [...this.publicRooms, ...this.privateRooms.values()]) {
        room.step(1 / 30)
        if (tick % 2 === 0) room.sync()
      }
      if (tick % 300 === 0) this.expire()
    }, 1000 / 30)
  }

  connect(send: (data: string) => void, close: (code: number, reason: string) => void) {
    let session: Session | undefined
    let player: Player | undefined
    let ended = false
    let credit = 32
    let last = Date.now()

    const disconnect = () => {
      if (ended) return
      ended = true
      clearTimeout(joinLimit)
      if (!session || !player) return
      const { room, invite } = session
      room.remove(player)
      session.until = Date.now() + 90000
      if (!room.members.size) {
        if (invite) this.privateRooms.delete(invite)
        else this.publicRooms.delete(room)
      }
      if (this.clock !== undefined && !this.privateRooms.size && !this.publicRooms.size) {
        clearInterval(this.clock)
        this.clock = undefined
      }
    }
    const reject = (code: number, reason: string) => {
      disconnect()
      close(code, reason)
    }
    const joinLimit = setTimeout(() => reject(4408, 'Join timed out'), 10000)

    const receive = (data: string) => {
      if (ended) return
      const now = Date.now()
      credit = Math.min(32, credit + (now - last) * 0.02) - 1
      last = now
      if (credit < 0 || data.length > 1024) return
      let c
      try {
        c = JSON.parse(data)
      } catch {
        return
      }
      if (player && session) {
        session.room.command(player, c)
        return
      }
      if (c?.type !== 'join' || !isHat(c.hat)) return
      if (c.invite !== undefined && !isInvite(c.invite)) return reject(4400, 'Invalid room link')
      const invite: string | undefined = c.invite
      const old = this.sessions.get(c.token)
      const resume = old && old.invite === invite && old.until > now && old.until < Infinity ? old : null
      let room: Room
      if (invite) {
        room = this.privateRooms.get(invite) ?? new Room()
        if (room.members.size >= roomSize) return reject(4409, 'This room is full')
        this.privateRooms.set(invite, room)
      } else {
        room = (resume && resume.room.members.size < roomSize
          ? resume.room
          : Array.from(this.publicRooms).find((r) => r.members.size < roomSize)) ?? new Room()
        this.publicRooms.add(room)
      }
      clearTimeout(joinLimit)
      this.start()
      const user = resume?.user ?? identity()
      const token = resume ? c.token : crypto.randomUUID()
      room.report = this.report
      session = { user, room, invite, until: Infinity }
      this.sessions.set(token, session)
      player = room.add(c.hat, (e) => send(JSON.stringify(e)), user)
      player.send({ type: 'welcome', id: user.id, token })
      room.sync()
    }
    return { receive, disconnect }
  }
}
