export type Point = { x: number; z: number }
export const point = (x: number, z: number): Point => ({ x, z })
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
export const mix = (a: number, b: number, f: number) => a + (b - a) * f
export const ease = (t: number) => t * t * (3 - 2 * t)
export const hats = [
  'Classic',
  'Orange',
  'Onsen Towel',
  'Green Sprout',
  'Flower',
  'Rubber Duck',
  'Strawberry',
  'Round Glasses',
  'Knitted Hat',
  'Mini Snowman',
  'Bath Foam Flower',
  'Santa Hat',
  'Reindeer Antlers',
  'Candy Cane',
]
export const christmasHats = [11, 12, 13]
export const isHat = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < hats.length
export type Slot = {
  id: string
  pool: string
  approach: Point
  edge: Point
  soak: Point
  yaw: number
}
export type Pool = Point & {
  id: string
  label: string
  rx: number
  rz: number
  tub: boolean
  water: number
  slots: Slot[]
}
function bath(
  id: string,
  label: string,
  x: number,
  z: number,
  rx: number,
  rz: number,
  tub: boolean,
  seats: number[][],
): Pool {
  // Each seat has its own route over the rim, reversible on exit.
  const slots = seats.map(([dx, dz, ex, ez, yaw], i) => ({
    id: id + i,
    pool: id,
    soak: point(x + dx, z + dz),
    yaw,
    edge: point(x + ex * rx, z + ez * rz),
    approach: point(x + ex * (rx + 1.02), z + ez * (rz + 1.02)),
  }))
  return { id, label, x, z, rx, rz, tub, water: tub ? 0.62 : 0.34, slots }
}
const pair = [
  [-0.99, 0, -0.4, 0.916, 0.13],
  [0.99, 0, 0.52, 0.86, -0.13],
]
export const pools = [
  bath('spring', 'Shared spring', 0, -0.44, 4.14, 2.46, false, [
    [-2.07, 0, -0.63, 0.78, 0.24],
    [0, -1.01, 0, -1, 0.02],
    [2.07, 0, 0.63, 0.78, -0.24],
    [0, 1, 0, 1, -0.12],
  ]),
  bath('cedar', 'Cedar bath', -6.85, -3.46, 1.39, 1.35, true, [[0, 0, 0, 1, 0.32]]),
  bath('stones', 'Garden for two', -7.35, 2.71, 2.19, 1.61, false, pair),
  bath('hinoki', 'Hinoki for two', 6.66, -3.68, 2.23, 1.36, true, [
    [-0.99, 0, -0.3, 0.954, 0.14],
    [0.99, 0, 0.3, 0.954, -0.14],
  ]),
  bath('mist', 'Mist bath', 7.27, 2.75, 1.63, 1.61, false, [[0, 0, -0.5, 0.866, -0.34]]),
]
export const slots = pools.flatMap((p) => p.slots)
// Mirrored across the shared spring. The deck and walking map use the same anchors.
export const frontLantern = point(1.72, 3.17)
export const shelf = point(9.77, -0.65)
export const giftBox = point(-9.19, -1)
export const giftReach = 1.6
export const fitting = point(7.49, -0.32)
export const roomSize = 10
export const walkSpeed = 2.48
export type Mode = 'idle' | 'walk' | 'enter' | 'soak' | 'exit' | 'equip'
export type Avatar = Point & {
  id: string
  name: string
  hat: number
  y: number
  yaw: number
  mode: Mode
  seat: string | null
  cuddle: boolean
  // Server-to-client delta only. Missing keeps the current plan, null cancels it.
  route?: Point[] | null
}
export type Emote = 'love' | 'hi'
export type Command =
  | { type: 'gift' }
  | { type: 'move'; x: number; z: number }
  | { type: 'keys'; x: number; z: number }
  | { type: 'soak'; seat: string }
  | { type: 'leave' }
  | { type: 'equip'; hat: number }
  | { type: 'emote'; kind: Emote }
  | { type: 'report'; id: string }
export type Event =
  | { type: 'welcome'; id: string; token: string }
  | { type: 'sync'; players: Avatar[]; removed: string[]; reservations: Record<string, string> }
  | { type: 'emote'; id: string; kind: Emote }
  | { type: 'notice'; text: string }

// 128 random bits. The URL fragment stays outside HTTP request paths and logs.
export function isInvite(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{32}$/.test(value)
}
