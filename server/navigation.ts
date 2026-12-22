import { clamp, distance, frontLantern, point, pools, type Point } from '../shared/world.ts'

// Expand every obstacle by the radius of a waddling belly.
export function clear({ x, z }: Point) {
  if (x < -10.1 || x > 10.1 || z < -4.66 || z > 5.42) return false
  if ((x > 7.68 && z > -2.03 && z < 0.85) || (x > 8.15 && z < 0) || (x < -8.25 && z < -0.58))
    return false
  if (Math.abs(x) > 8.99 && z > 3.25) return false
  if (
    Math.hypot(Math.abs(x) - 4.36, z + 4.836) < 1.27 ||
    Math.hypot(Math.abs(x) - frontLantern.x, z - frontLantern.z) < 1.04 ||
    Math.hypot(Math.abs(x) - 10.18, z - 3.69) < 1.35
  )
    return false
  if ((x > 6.9 && z > 4.36) || (x > 8.33 && z < 3.1)) return false
  for (const p of pools)
    if (((x - p.x) / (p.rx + 0.76)) ** 2 + ((z - p.z) / (p.rz + 0.76)) ** 2 < 1) return false
  return true
}
function visible(a: Point, b: Point) {
  const steps = Math.ceil(distance(a, b) / 0.075)
  for (let i = 1; i <= steps; i++)
    if (!clear(point(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps))) return false
  return true
}
const cells: Point[] = []
const neighbors: number[][] = []
const width = 103
for (let j = 0; j < 51; j++)
  for (let i = 0; i < width; i++) {
    const p = point(i * 0.2 - 10.2, j * 0.2 - 4.6)
    cells.push(p)
  }
for (const [i, p] of cells.entries()) {
  neighbors[i] = []
  if (clear(p))
    for (const d of [-width, width, -1, 1]) {
      const q = cells[i + d]
      if (q && clear(q) && distance(q, p) < 0.21 && visible(p, q)) neighbors[i].push(i + d)
    }
}
function nearest(target: Point, from?: Point) {
  let best = Infinity,
    k = -1
  for (const [i, p] of cells.entries()) {
    if (!neighbors[i].length) continue
    const d = (target.x - p.x) ** 2 + (target.z - p.z) ** 2
    if (d < best && (!from || visible(from, p))) {
      best = d
      k = i
    }
  }
  return k
}
export function route(a: Point, target: Point): Point[] {
  const end = nearest(target)
  if (end < 0) return []
  const b = clear(target) ? target : cells[end]
  if (visible(a, b)) return [b]
  const start = nearest(a, a)
  if (start < 0) return []
  const prev = new Int32Array(cells.length).fill(-1)
  prev[start] = start
  const queue = [start]
  for (const i of queue) {
    if (i === end) break
    for (const j of neighbors[i])
      if (prev[j] < 0) {
        prev[j] = i
        queue.push(j)
      }
  }
  if (prev[end] < 0) return []
  const path = [b]
  for (let i = end; i !== start; i = prev[i]) path.push(cells[i])
  path.push(cells[start])
  const smoothed: Point[] = []
  for (let i = path.length - 1; i >= 0; ) {
    let j = i
    while (j > 0 && visible(a, path[j - 1])) j--
    a = path[j]
    smoothed.push(a)
    i = j - 1
  }
  return smoothed
}
// Allow sliding along a rounded edge even when a key points partly into it.
export function slide(a: Point, x: number, z: number) {
  for (const angle of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
    const s = Math.sin(angle),
      c = Math.cos(angle)
    const b = point(a.x + (x * c - z * s) * c, a.z + (z * c + x * s) * c)
    if (clear(b)) return b
  }
  return point(a.x, a.z)
}
export function freePlace(p: Point, people: Point[], radius = 1.72) {
  const open = (q: Point) => clear(q) && people.every((a) => distance(q, a) > radius)
  if (open(p)) return p
  for (let ring = 1; ring < 25; ring++)
    for (let i = 0; i < 20; i++) {
      const q = point(p.x + 0.34 * ring * Math.sin(i * 2.4), p.z + 0.34 * ring * Math.cos(i * 2.4))
      if (open(q)) return q
    }
  return p
}
