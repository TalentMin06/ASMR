import * as T from 'three'
import { night } from './night'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
export type Paint = number | T.Material
export const pi = Math.PI,
  tau = pi * 2,
  sin = Math.sin,
  cos = Math.cos
export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
let seed = 32545
export function rand() {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
export function canvasMap(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}
export const wood = canvasMap(1024, 128, (c) => {
  c.fillStyle = '#f7eeea'
  c.fillRect(0, 0, 1024, 128)
  for (let i = 0; i < 630; i++) {
    const y = rand() * 145 - 9,
      f = rand() * tau
    c.strokeStyle = rand() < 0.5 ? '#572e2916' : '#fff6e940'
    c.lineWidth = rand() ** 4 * 1.9 + 0.17
    c.beginPath()
    for (let x = 0; x <= 1024; x += 8)
      c.lineTo(
        x,
        y + sin(x * 0.006 + f) * 1.5 + 3 * sin(y * 0.12 + x * 0.011) + sin(0.026 * x + f) * 0.43,
      )
    c.stroke()
  }
  for (let i = 0; i < 12000; i++) {
    c.fillStyle = '#49242008'
    c.fillRect(rand() * 1024, rand() * 128, rand() * 6, 1)
  }
})
export function grain(stone = false) {
  return canvasMap(256, 256, (c) => {
    c.fillStyle = '#fff'
    c.fillRect(0, 0, 256, 256)
    if (stone)
      for (let size = 8; size <= 64; size *= 2) {
        const tile = document.createElement('canvas')
        tile.width = tile.height = size
        const ctx = tile.getContext('2d')!
        for (let x = 0; x < size; x++)
          for (let y = 0; y < size; y++) {
            ctx.fillStyle = 'rgba(53,54,87,' + rand() * 0.148 + ')'
            ctx.fillRect(x, y, 1, 1)
          }
        c.drawImage(tile, 0, 0, 256, 256)
      }
    for (let i = 0; i < 39000; i++) {
      c.fillStyle = i % 2 ? '#593f450f' : '#fffafa24'
      c.fillRect(rand() * 256, rand() * 256, 1, stone ? 1 : 2)
    }
  })
}
export const granite = grain(true),
  plush = grain()
const palette = new Map<string, T.MeshStandardMaterial>()
export function mat(color: number, map?: T.Texture, roughness = 0.85) {
  const key = color + '-' + map?.id + '-' + roughness
  if (!palette.has(key))
    palette.set(key, new T.MeshStandardMaterial({ color, roughness, map: map ?? null }))
  return palette.get(key)!
}
export const timber = (color: number) => mat(color, wood, 0.79)
export function mesh(parent: T.Object3D, geo: T.BufferGeometry, paint: Paint, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, typeof paint === 'number' ? mat(paint) : paint)
  m.position.set(x, y, z)
  parent.add(m)
  m.receiveShadow = m.castShadow = !(m.material instanceof T.MeshBasicMaterial || m.material.transparent)
  return m
}
const shapes = new Map<string, T.BufferGeometry>()
function shape(id: string, fn: () => T.BufferGeometry) {
  if (!shapes.has(id)) shapes.set(id, fn())
  return shapes.get(id)!
}
export function box(
  p: T.Object3D,
  c: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0.035,
  n = 1,
) {
  const geo = shape([w, h, d, r, n].join(), () =>
    r ? new RoundedBoxGeometry(w, h, d, n, r) : new T.BoxGeometry(w, h, d),
  )
  return mesh(p, geo, c, x, y, z)
}
// Variable exponent superellipsoids keep the transition from flat faces to curved edges smooth.
export function rounded(e = 1, segments = 24, deform?: (a: T.Vector3) => void) {
  const geo = new T.SphereGeometry(1, segments, Math.ceil(segments * 0.67))
  const xyz = geo.attributes.position
  const power = (x: number) => Math.sign(x) * Math.abs(x) ** e
  const a = v()
  for (let i = 0; i < xyz.count; i++) {
    a.fromBufferAttribute(xyz, i).set(power(xyz.getX(i)), power(xyz.getY(i)), power(xyz.getZ(i)))
    deform?.(a)
    xyz.setXYZ(i, a.x, a.y, a.z)
  }
  geo.computeVertexNormals()
  // weld shading at the UV seam and poles
  const n = geo.attributes.normal
  for (let i = 0; i < xyz.count; i += segments + 1) {
    if (i === 0 || i + segments === xyz.count - 1) {
      for (let k = 0; k <= segments; k++) n.setXYZ(i + k, 0, i ? -1 : 1, 0)
    } else {
      a.fromBufferAttribute(n, i)
        .add(v().fromBufferAttribute(n, i + segments))
        .normalize()
      for (const k of [i, i + segments]) n.setXYZ(k, a.x, a.y, a.z)
    }
  }
  return geo
}
export function oval(
  p: T.Object3D,
  c: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h = w,
  d = w,
  e = 1,
  n = 20,
) {
  const m = mesh(
    p,
    shape('oval' + e + '-' + n, () => rounded(e, n)),
    c,
    x,
    y,
    z,
  )
  m.scale.set(w, h, d)
  return m
}
export function cyl(
  p: T.Object3D,
  c: Paint,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  r2 = r,
  n = 32,
) {
  return mesh(
    p,
    shape('c' + [r, h, r2, n].join(), () => new T.CylinderGeometry(r, r2, h, n)),
    c,
    x,
    y,
    z,
  )
}
export function ring(
  p: T.Object3D,
  c: Paint,
  x: number,
  y: number,
  z: number,
  r: number,
  t: number,
  n = 48,
) {
  const m = mesh(
    p,
    shape('r' + [r, t, n].join(), () => new T.TorusGeometry(r, t, 8, n)),
    c,
    x,
    y,
    z,
  )
  m.rotation.x = -pi / 2
  return m
}
export function line(p: T.Object3D, c: Paint, points: number[][], radius: number, n = 12) {
  const curve = new T.CatmullRomCurve3(points.map(([x, y, z]) => v(x, y, z)))
  return mesh(p, new T.TubeGeometry(curve, n, radius, 6, false), c)
}
const fade = canvasMap(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 1, 64, 64, 64)
  for (let i = 0; i <= 16; i++) g.addColorStop(i / 16, 'rgba(255,255,255,' + (1 - i / 16) ** 2 + ')')
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
})
export function glow(
  p: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  opacity = 0.43,
  color = 0xff942c,
) {
  const light = new T.Sprite(
    new T.SpriteMaterial({
      map: fade,
      color,
      blending: T.AdditiveBlending,
      transparent: true,
      opacity,
      depthWrite: false,
    }),
  )
  light.position.set(x, y, z)
  light.scale.set(w, h, 1)
  light.renderOrder = 4
  p.add(light)
  return light
}
export function stain(
  p: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  opacity = 0.8,
  color = night.shadow.contact,
  light = false,
) {
  const m = mesh(
    p,
    shape('plane', () => new T.PlaneGeometry()),
    new T.MeshBasicMaterial({
      map: fade,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: light ? T.AdditiveBlending : T.NormalBlending,
    }),
    x,
    y,
    z,
  )
  m.rotation.x = -pi / 2
  m.scale.set(w, d, 1)
  return m
}
// Batch opaque pieces that share the same texture, moving their tint to vertex colors.
export function batch(root: T.Object3D) {
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  const groups = new Map<string, { material: T.MeshStandardMaterial; parts: T.BufferGeometry[] }>()
  const remove: T.Object3D[] = []
  root.traverse((o) => {
    if (
      !(o instanceof T.Mesh) ||
      !(o.material instanceof T.MeshStandardMaterial) ||
      o.material.transparent ||
      o.material.vertexColors
    )
      return
    const key = o.material.map?.uuid ?? 'plain'
    if (!groups.has(key)) {
      const m = o.material.clone()
      m.color.set(0xffffff)
      m.vertexColors = true
      groups.set(key, { material: m, parts: [] })
    }
    const geo: T.BufferGeometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    geo.applyMatrix4(inverse.clone().multiply(o.matrixWorld))
    const color = o.material.color
    const count = geo.attributes.position.count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3)
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    groups.get(key)!.parts.push(geo)
    remove.push(o)
  })
  for (const o of remove) o.removeFromParent()
  for (const { material, parts } of groups.values()) mesh(root, mergeGeometries(parts), material)
}
