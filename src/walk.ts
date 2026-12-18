import { clamp, type Avatar, type Point } from '../shared/world.ts'

// Lobby sends a delta every two 30 Hz simulation steps. Play those segments
// on the RAF clock, with half a segment of slack for irregular delivery.
const interval = 1000 / 15
const delay = interval * 1.5

export class Walk {
  private samples = Array.from({ length: 4 }, () => ({ x: 0, z: 0, yaw: 0, end: 0 }))
  private head = 0
  private count = 0
  private time = 0
  private end = 0

  clear() {
    this.count = 0
  }

  receive(p: Pick<Avatar, 'x' | 'z' | 'yaw'>, now: number) {
    // A stalled tab or a long network gap must not leave a backlog to replay.
    if (now > this.end + interval) this.clear()
    if (this.count) {
      const last = this.samples[(this.head + this.count - 1) % this.samples.length]
      if (last.x === p.x && last.z === p.z) {
        // Joining players trigger duplicate snapshots. A reversal between the
        // two simulation ticks can also give zero displacement but a new yaw.
        // Ease into that turn instead of queuing a stationary segment.
        if (last.yaw !== p.yaw) {
          last.yaw = p.yaw
          this.end += interval
          last.end = this.end
        }
        return
      }
    }
    if (this.count === this.samples.length) this.clear()
    if (!this.count) {
      this.time = now
      this.end = now + delay
    } else {
      // Track slow drift between clocks without copying packet jitter into each step.
      const error = now + delay - (this.end + interval)
      this.end += interval + clamp(error * 0.05, -2, 2)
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
