import {
  point,
  distance,
  ease,
  mix,
  pools,
  slots,
  fitting,
  isHat,
  christmasHats,
  giftBox,
  giftReach,
  walkSpeed,
  clamp,
  type Avatar,
  type Point,
  type Command,
  type Event,
  type Slot,
} from '../shared/world.ts'
import { clear, route, slide, freePlace } from './navigation.ts'

export type Sender = (e: Event) => void
export function identity() {
  const names = [
    'Mochi',
    'Yuzu',
    'Sora',
    'Mugi',
    'Maru',
    'Haru',
    'Kinako',
    'Yuki',
    'Momo',
    'Kumo',
    'Ume',
    'Miso',
  ]
  const [name, suffix] = crypto.getRandomValues(new Uint32Array(2))
  return { id: crypto.randomUUID(), name: names[name % names.length] + ' ' + (10 + suffix % 90) }
}
export class Player {
  state: Avatar
  send: Sender
  keys = point(0, 0)
  keyExpiry = 0
  path: Point[] = []
  sentPath?: Point[]
  reserve?: Slot
  deadline = 0
  outfit?: number
  seekingGift = false
  timer = 0
  afterExit?: Command
  cooldown = { hi: 0, love: 0, report: 0 }
  constructor(pos: Point, hat: number, user: ReturnType<typeof identity>, send: Sender) {
    this.state = { ...user, ...pos, y: 0, yaw: -0.18, mode: 'idle', seat: null, hat, cuddle: false }
    this.send = send
  }
  stop() {
    this.path = []
    this.reserve = undefined
    this.outfit = undefined
    this.seekingGift = false
    this.keys = point(0, 0)
    this.timer = 0
    this.state.mode = 'idle'
  }
}
const transitionTime = 1.74
const turn = (p: Avatar, yaw: number, dt: number) => {
  const diff = yaw - p.yaw
  p.yaw += Math.atan2(Math.sin(diff), Math.cos(diff)) * Math.min(1, dt * 9)
}
export class Room {
  members = new Map<string, Player>()
  elapsed = 0
  previous = new Map<string, string>()
  lastReservations = ''
  report: (from: string, who: string) => Promise<void> = async () => {}
  broadcast(e: Event) {
    for (const p of this.members.values()) p.send(e)
  }
  others(p?: Player) {
    return Array.from(this.members.values())
      .filter((v) => v !== p && !v.state.seat)
      .map((v) => v.state)
  }
  add(hat = 0, send: Sender = () => {}, user = identity()) {
    const pos = freePlace(point(0, 3.85), this.others(), 1.83)
    const p = new Player(pos, isHat(hat) ? hat : 0, user, send)
    this.members.set(user.id, p)
    this.previous.clear()
    return p
  }
  remove(p: Player) {
    this.members.delete(p.state.id)
    this.broadcast({
      type: 'sync',
      players: [],
      removed: [p.state.id],
      reservations: this.reservations(),
    })
    this.previous.delete(p.state.id)
    this.couples()
  }
  reservations() {
    const r: Record<string, string> = {}
    for (const p of this.members.values()) {
      if (p.reserve) r[p.reserve.id] = p.state.id
      if (p.state.seat) r[p.state.seat] = p.state.id
    }
    return r
  }
  sync() {
    const players: Avatar[] = []
    for (const p of this.members.values()) {
      const { state } = p
      const serialized = JSON.stringify(state)
      // Routing replaces the array; stepping only consumes its waypoints.
      // Send a copy once per new route, never a path supplied by the client.
      const plan = state.mode === 'walk' && (p.path.length || p.path === p.sentPath)
        ? p.path : undefined
      if (plan !== p.sentPath && state.mode === 'walk') {
        players.push({ ...state, route: plan?.slice() ?? null })
      } else if (this.previous.get(state.id) !== serialized) players.push(state)
      p.sentPath = plan
      this.previous.set(state.id, serialized)
    }
    const reservations = this.reservations(),
      key = JSON.stringify(reservations)
    if (players.length || key !== this.lastReservations)
      this.broadcast({ type: 'sync', players, removed: [], reservations })
    this.lastReservations = key
  }
  command(p: Player, c: Command) {
    if (!c || typeof c !== 'object' || !this.members.has(p.state.id)) return
    const a = p.state
    if (c.type === 'emote') {
      if ((c.kind !== 'hi' && c.kind !== 'love') || p.cooldown[c.kind] > this.elapsed) return
      p.cooldown[c.kind] = this.elapsed + (c.kind === 'hi' ? 2 : 3)
      this.broadcast({ type: 'emote', kind: c.kind, id: a.id })
      return
    }
    if (c.type === 'report') {
      if (c.id !== a.id && this.members.has(c.id) && p.cooldown.report <= this.elapsed) {
        p.cooldown.report = this.elapsed + 30
        this.report(a.id, c.id).then(
          () => p.send({ type: 'notice', text: 'Report sent' }),
          () => p.send({ type: 'notice', text: 'Could not record report' }),
        )
      }
      return
    }
    switch (c.type) {
      case 'keys':
      case 'move': {
        const limit = c.type === 'keys' ? 1 : 20
        if (![c.x, c.z].every((v) => Number.isFinite(v) && Math.abs(v) <= limit)) return
        if (c.type === 'keys' && !c.x && !c.z) {
          p.keys = point(0, 0)
          if (p.afterExit?.type === 'keys') p.afterExit = undefined
          return
        }
        break
      }
      case 'soak':
        if (!slots.some((s) => s.id === c.seat) || a.seat === c.seat) return
        if (this.reservations()[c.seat]) {
          p.send({ type: 'notice', text: 'This spot is taken' })
          return
        }
        break
      case 'equip':
        if (!isHat(c.hat) || christmasHats.includes(c.hat)) return
        break
      case 'gift':
      case 'leave':
        break
      default:
        return
    }
    if (a.seat) {
      // A transfer keeps the old spot through exit and claims the destination
      // now, so no second player can win the race while this one climbs out.
      p.reserve = c.type === 'soak' ? slots.find((s) => s.id === c.seat) : undefined
      p.afterExit = c.type === 'leave' ? undefined : c
      if (a.mode === 'soak') p.timer = transitionTime
      a.mode = 'exit'
      this.couples()
      return
    }
    p.stop()
    switch (c.type) {
      case 'move':
        p.path = route(a, freePlace(point(c.x, c.z), this.others(p)))
        break
      case 'keys':
        p.keys = point(c.x, c.z)
        p.keyExpiry = this.elapsed + 0.66
        break
      case 'soak':
        p.reserve = slots.find((s) => s.id === c.seat)!
        p.deadline = this.elapsed + 16
        p.path = route(a, p.reserve.approach)
        if (!p.path.length) p.stop()
        break
      case 'gift':
        if (distance(a, giftBox) <= giftReach) this.openGift(p)
        else {
          // Approach from the aisle beside the box, outside the scenery collision area.
          p.path = route(a, point(giftBox.x + 1.48, giftBox.z + .48))
          p.seekingGift = p.path.length > 0
        }
        break
      case 'equip':
        p.path = route(a, freePlace(fitting, this.others(p), 1.45))
        if (!p.path.length || distance(p.path.at(-1)!, fitting) > 1.8) p.path = route(a, fitting)
        p.outfit = c.hat
        break
    }
  }
  openGift(p: Player) {
    p.stop()
    if (distance(p.state, giftBox) > giftReach) return
    const choices = christmasHats.filter(id => id !== p.state.hat)
    p.state.hat = choices[Math.floor(Math.random() * choices.length)]
    this.sync()
  }
  couples() {
    for (const { state: a } of this.members.values()) {
      const pool = pools.find(
        (pool) => pool.slots.length === 2 && pool.slots.some((s) => s.id === a.seat),
      )
      a.cuddle =
        a.mode === 'soak' &&
        !!pool &&
        pool.slots.every((s) =>
          Array.from(this.members.values()).some(
            (p) => p.state.mode === 'soak' && p.state.seat === s.id,
          ),
        )
    }
  }
  transition(p: Player, dt: number) {
    const a = p.state
    const slot = slots.find((s) => s.id === a.seat)!
    const water = pools.find((b) => b.id === slot.pool)!.water
    const entering = a.mode === 'enter'
    p.timer = clamp(p.timer + (entering ? dt : -dt), 0, transitionTime)
    const t = p.timer / transitionTime,
      f = ease(t)
    // The belly clears the lip before lowering into the water.
    a.x = mix(slot.approach.x, slot.soak.x, f)
    a.z = mix(slot.approach.z, slot.soak.z, f)
    a.y = (water + 0.35) * ease(Math.min(t * 3, 1)) - 0.95 * ease(clamp((t - 0.56) / 0.44, 0, 1))
    const dir = entering ? 1 : -1
    turn(
      a,
      t > 0.57 && entering
        ? slot.yaw
        : Math.atan2((slot.soak.x - slot.approach.x) * dir, (slot.soak.z - slot.approach.z) * dir),
      dt,
    )
    if (t === 1) {
      a.mode = 'soak'
      a.yaw = slot.yaw
    }
    if (t === 0) {
      a.seat = null
      p.stop()
      const next = p.afterExit
      p.afterExit = undefined
      if (next) this.command(p, next)
    }
  }
  update(p: Player, dt: number) {
    const a = p.state
    if (a.mode === 'enter' || a.mode === 'exit') return this.transition(p, dt)
    if (a.mode === 'soak') return
    if (a.mode === 'equip') {
      turn(a, -0.22, dt)
      if ((p.timer -= dt) <= 0) p.stop()
      return
    }
    if (p.reserve && p.deadline <= this.elapsed) {
      p.stop()
      return
    }
    const target = p.path[0]
    const key = this.elapsed < p.keyExpiry ? Math.hypot(p.keys.x, p.keys.z) : 0
    if (key || target) {
      const len = key || distance(target, a)
      const step = key ? walkSpeed * dt : Math.min(len, walkSpeed * dt)
      const x = (key ? p.keys.x : target.x - a.x) / (len || 1),
        z = (key ? p.keys.z : target.z - a.z) / (len || 1)
      const next = key ? slide(a, x * step, z * step) : point(a.x + x * step, a.z + z * step)
      // Walkers pass on their right in open space. Never give another
      // avatar a hard blocking collider in the narrow aisles.
      if (key || len > 0.7) {
        for (const q of this.members.values()) {
          if (q === p || q.state.mode !== 'walk') continue
          const dx = q.state.x - a.x,
            dz = q.state.z - a.z
          const ahead = x * dx + z * dz
          if (ahead < 0 || ahead > 2.3 || Math.abs(x * dz - z * dx) > 1.42) continue
          const offset = step * 0.48
          const side = point(next.x + z * offset, next.z - x * offset)
          if (clear(side)) Object.assign(next, side)
          break
        }
      }
      if (clear(next)) Object.assign(a, next)
      else if (target) p.path = route(a, p.path.at(-1)!)
      if (len > 0.01) turn(a, Math.atan2(x, z), dt)
      a.mode = 'walk'
      if (!key && len <= step + 0.00001) p.path.shift()
      return
    }
    if (p.reserve && distance(a, p.reserve.approach) < 0.1) {
      a.mode = 'enter'
      a.seat = p.reserve.id
      p.reserve = undefined
      p.timer = 0
    } else if (p.seekingGift) this.openGift(p)
    else if (p.outfit !== undefined && distance(a, fitting) < 1.81) {
      a.mode = 'equip'
      a.hat = p.outfit
      p.timer = 1.3
    } else if (a.mode === 'walk') p.stop()
  }
  step(dt: number) {
    this.elapsed += dt
    for (const p of this.members.values()) this.update(p, dt)
    this.couples()
    // Standing players yield without blocking a path or displacing a bather.
    for (const p of this.members.values()) {
      const a = p.state
      if (a.mode !== 'idle') continue
      for (const q of this.members.values()) {
        if (q === p || q.state.mode === 'soak') continue
        const b = q.state,
          d = distance(a, b)
        if (d >= 1.74) continue
        const step = Math.min(2.7 * dt, (1.74 - d) * 0.37)
        Object.assign(a, slide(a, d ? ((a.x - b.x) * step) / d : step, d ? ((a.z - b.z) * step) / d : 0))
      }
    }
  }
}
