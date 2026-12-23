import { clamp, type Avatar, type Point } from '../shared/world.ts'

// Lobby sends a delta every two 30 Hz simulation steps. Keep the usual
// 100 ms schedule on stable connections, including the first step.
const interval = 1000 / 15
const delay = interval * 1.5
const grace = 2 * interval

export class Walk {
  private samples = Array.from({ length: 8 }, () => ({ x: 0, z: 0, yaw: 0, end: 0 }))
  private head = 0
  private count = 0
  private time = 0
  private end = 0

  clear() {
    this.count = 0
  }

  receive(p: Pick<Avatar, 'x' | 'z' | 'yaw'>, now: number) {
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
