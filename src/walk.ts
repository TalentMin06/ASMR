import { clamp, distance, mix, walkSpeed, type Avatar, type Point } from '../shared/world.ts'

type Update = Pick<Avatar, 'x' | 'z' | 'yaw' | 'route'>
type Waypoint = Point & { at: number }

// A click has a server-approved path. Use distance along that polyline as the
// playback clock, so a late WebSocket message cannot interrupt each footstep.
class PlannedWalk {
  private points: Waypoint[] = []
  private travel = 0
  private confirmed = 0
  private received: number
  private time: number
  private next = 1
  yaw: number

  constructor(from: Point, first: Update, route: Point[], now: number) {
    this.time = this.received = now
    this.yaw = first.yaw
    // On redirect, finish the short link from the displayed pose to the
    // server's first position before following the new corners.
    this.points.push({ x: from.x, z: from.z, at: 0 })
    this.append(first)
    this.confirmed = this.points.at(-1)!.at
    for (const p of route) this.append(p)
  }

  private append(p: Point) {
    const last = this.points.at(-1)!
    const length = distance(last, p)
    if (length > 1e-6) this.points.push({ x: p.x, z: p.z, at: last.at + length })
  }

  confirm(p: Point, now: number) {
    // Locate the authoritative position even when a burst spans a corner.
    // If another walker deflects us off the route, resume snapshot playback.
    let best = Infinity, at = 0
    for (let i = 1; i < this.points.length; i++) {
      const a = this.points[i - 1], b = this.points[i]
      if (b.at < this.confirmed) continue
      const dx = b.x - a.x, dz = b.z - a.z
      const u = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz), 0, 1)
      const error = Math.hypot(p.x - a.x - dx * u, p.z - a.z - dz * u)
      if (error < best) {
        best = error
        at = mix(a.at, b.at, u)
      }
    }
    if (best > 0.06 || at < this.confirmed - 0.01) return false
    this.confirmed = at
    this.received = now
    return true
  }

  get arrived() {
    return this.travel >= this.points.at(-1)!.at
  }

  advance(position: Point, now: number) {
    if (now <= this.time || this.points.length < 2) return
    const dt = (now - this.time) / 1000
    // Ignore small timing differences. Ease out accumulated drift without
    // replaying a burst at double speed. Stop after 650 ms without progress.
    const error = this.confirmed + walkSpeed * (this.time - this.received) / 1000 - this.travel
    this.time = now
    const correction = clamp(error - clamp(error, -0.25, 0.25), -0.2, 0.25)
    const limit = Math.min(this.points.at(-1)!.at, this.confirmed + walkSpeed * 0.65)
    this.travel = Math.max(this.travel, Math.min(limit, this.travel + walkSpeed * dt * (1 + correction)))
    while (this.next < this.points.length - 1 && this.points[this.next].at < this.travel) this.next++
    const a = this.points[this.next - 1], b = this.points[this.next]
    const u = (this.travel - a.at) / (b.at - a.at)
    position.x = mix(a.x, b.x, u)
    position.z = mix(a.z, b.z, u)
    // Match the server's 30% turn per 30 Hz step at any display refresh rate.
    const turn = Math.atan2(b.x - a.x, b.z - a.z) - this.yaw
    this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 10.7))
  }
}

// Lobby sends a delta every two 30 Hz simulation steps. Keep the usual
// 100 ms schedule on stable connections, including the first step.
const interval = 1000 / 15
const delay = interval * 1.5
const grace = 2 * interval

export class Walk {
  private plan?: PlannedWalk
  private samples = Array.from({ length: 8 }, () => ({ x: 0, z: 0, yaw: 0, end: 0 }))
  private head = 0
  private count = 0
  private time = 0
  private end = 0

  clear() {
    this.count = 0
    this.plan = undefined
  }

  get yaw() {
    return this.plan?.yaw
  }

  get arrived() {
    return this.plan?.arrived ?? false
  }

  receive(p: Update, now: number, position?: Point) {
    if (p.route !== undefined) {
      this.clear()
      if (p.route?.length) {
        this.plan = new PlannedWalk(position ?? p, p, p.route, now)
        return
      }
    }
    if (this.plan) {
      if (this.plan.confirm(p, now)) return
      this.clear()
    }
    // A stalled tab or a long network gap must not leave a backlog to replay.
    if (now > this.end + grace) this.clear()
    if (this.count) {
      const last = this.samples[(this.head + this.count - 1) % this.samples.length]
      if (last.x === p.x && last.z === p.z) {
        // Joining players trigger duplicate snapshots. A reversal between the
        // two simulation ticks can also give zero displacement but a new yaw.
        // Ease into that turn instead of queuing a stationary segment.
        if (last.yaw !== p.yaw) {
          last.yaw = p.yaw
          this.end = Math.max(last.end, this.end + interval)
          last.end = this.end
        }
        return
      }
      // Carry forward any time the renderer used to ease into the last sample.
      this.end = last.end
    }
    if (this.count === this.samples.length) this.clear()
    if (!this.count) {
      this.time = now
      this.end = now + delay
    } else {
      // Build headroom quickly on late arrivals. Drain it gently when several
      // updates arrive together, preserving the intermediate points on turns.
      const error = now + delay - (this.end + interval)
      this.end += interval + clamp(error * 0.3, -1.25, 9)
    }
    const sample = this.samples[(this.head + this.count++) % this.samples.length]
    sample.x = p.x
    sample.z = p.z
    sample.yaw = p.yaw
    sample.end = this.end
  }

  advance(position: Point, now: number) {
    if (this.plan) return this.plan.advance(position, now)
    while (this.count && now > this.time) {
      const sample = this.samples[this.head]
      if (this.count === 1) {
        // Only ease out if the next packet is overdue. Keep the original
        // deadline in this.end so even a lost connection reaches a full stop.
        // Never extrapolate beyond a server-confirmed point (walls, pool rims).
        sample.end = Math.max(sample.end, Math.min(now + 30, this.end + grace))
      }
      const next = Math.min(now, sample.end)
      const dt = next - this.time
      const fraction = dt / (sample.end - this.time)
      position.x += (sample.x - position.x) * fraction
      position.z += (sample.z - position.z) * fraction
      this.time = next
      if (now < sample.end) break
      this.head = (this.head + 1) % this.samples.length
      this.count--
    }
  }
}
