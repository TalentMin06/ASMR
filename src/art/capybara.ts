import * as T from 'three'
import { accessory } from './accessories'
import { canvasMap, cos, group, line, mesh, oval, pi, rounded, sin, stain } from './model'
import { type Avatar, christmasHats, clamp, ease, mix, slots } from '../../shared/world'
import { Walk } from '../walk'

// Bake the cream belly and the contact shadows into the prototype only.
const matte = new T.MeshStandardMaterial({ vertexColors: true, roughness: .96 })
function tint(geometry: T.BufferGeometry, sample: (x: number, y: number, z: number, i: number) => T.Color) {
  const p = geometry.attributes.position
  const colors = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) sample(p.getX(i), p.getY(i), p.getZ(i), i).toArray(colors, i * 3)
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
  return geometry
}

const camel = new T.Color(0xd39c6e)
const cream = new T.Color(0xffdeaa)
const coffee = new T.Color(0x73503b)
// Shape the cheeks on the same surface as the haunches so they meet without seams.
const bodyShape = tint(rounded(.93, 56, (p) => {
  p.x *= .895 * (1 - .125 * p.y)
  p.z = p.z * 1.17 + .086 * p.y - .056
  p.y *= .85
  if (p.z > 0) {
    const cheek = Math.exp(-(((Math.abs(p.x) - .535) / .255) ** 2 + ((p.y - .1) / .268) ** 2))
    const front = ease(clamp(p.z / .72, 0, 1))
    p.x += p.x * .203 * cheek * front
    p.z += (.07 + .175 * cheek) * front
  }
}), (x, y, z) => {
  const belly = ease(clamp((-.21 - .79 * x * x - .21 * z * z - y) / .245, 0, 1))
  const chin = Math.exp(-((x / .49) ** 2 + ((y - .03) / .47) ** 2)) * Math.max(0, z)
  const cheek = Math.hypot((Math.abs(x) - .55) / .258, (y - .086) / .32)
  const fold = Math.exp(-(((cheek - 1.08) / .239) ** 2)) * clamp(.4 - y * 2, 0, 1)
  const light = Math.exp(-((cheek / .73) ** 2))
  return camel.clone().lerp(cream, belly)
    .multiplyScalar(1 - .38 * chin + (.19 * light - .37 * fold) * Math.max(0, z))
})

// Project the small facial details onto the curved snout, including the lip at its lower edge.
const muzzle = rounded(.7, 32, (p) => { p.x *= 1 - .04 * p.y })
const snout = new T.MeshStandardMaterial({
  roughness: .97,
  map: canvasMap(256, 256, c => {
    c.fillStyle = '#a56e4b'
    c.fillRect(0, 0, 256, 256)
    c.lineWidth = 7
    c.lineCap = 'round'
    c.strokeStyle = '#4b2818'
    c.beginPath()
    c.moveTo(128, 150)
    c.lineTo(128, 184)
    for (const sign of [-1, 1]) {
      const x = 128 + sign * 56
      const pit = c.createRadialGradient(x, 85, 3, x, 91, 16)
      pit.addColorStop(0, '#34180e')
      pit.addColorStop(.68, '#59311d')
      pit.addColorStop(.78, '#bc855e')
      pit.addColorStop(1, '#a56e4b')
      c.fillStyle = pit
      c.fillRect(x - 17, 73, 34, 36)
      c.moveTo(128, 184)
      c.bezierCurveTo(128, 203, 128 + sign * 25, 218, 128 + sign * 42, 209)
    }
    c.stroke()
  }),
})
const snoutPosition = muzzle.attributes.position
for (let i = 0; i < snoutPosition.count; i++) {
  muzzle.attributes.uv.setXY(i, .5 + .5 * snoutPosition.getX(i), .5 + .5 * snoutPosition.getY(i))
}

// Revolve the rim back into the ear instead of placing a flat disk on top.
const earProfile = [
  [0, -.09, 0x945736], [.099, -.074, 0xa56c49], [.149, -.031, 0xb47851],
  [.164, .026, 0xb97a51], [.151, .072, 0xbb815c], [.129, .089, 0xb2784d],
  [.107, .08, 0x955937], [.092, .056, 0x764328], [.068, .037, 0x69391f], [0, .029, 0x63341e],
]
const earShell = tint(new T.LatheGeometry(earProfile.map(([r, z]) => new T.Vector2(r, z)), 20),
  (_, __, ___, i) => new T.Color(earProfile[i % earProfile.length][2]))
earShell.rotateX(pi / 2)
earShell.scale(1, 1.15, 1)
function toeCrease(x: number, y: number, z: number) {
  return Math.exp(-(((Math.abs(x) - .37) / .124) ** 2)) * Math.max(0, z) * Math.max(0, -y)
}
const pawShape = tint(rounded(.74, 20, p => {
  p.z -= .18 * toeCrease(p.x, p.y, p.z)
}), (x, y, z) => coffee.clone().multiplyScalar(1 - .85 * toeCrease(x, y, z)))
pawShape.scale(.18, .175, .188)
const eyesDark = new T.MeshStandardMaterial({ color: 0x241712, roughness: .54 })

const heart = new T.Shape()
heart.moveTo(0, -0.8)
heart.bezierCurveTo(-1.9, 0.48, -0.52, 1.36, 0, 0.57)
heart.bezierCurveTo(0.52, 1.36, 1.9, 0.48, 0, -0.8)
const heartShape = new T.ExtrudeGeometry(heart, {
  depth: 0.17,
  bevelThickness: 0.095,
  bevelSize: 0.085,
  bevelSegments: 4,
  curveSegments: 12,
})
function build() {
  const torso = new T.Group()
  mesh(torso, bodyShape, matte)
  const head = group(torso, 0, .16, .42)
  mesh(head, muzzle, snout, 0, -.168, .713).scale.set(.467, .419, .319)
  const eyes = [],
    ears = []
  for (const s of [-1, 1]) {
    const eye = group(head, s * .466, .202, .556)
    eye.rotation.y = .61 * s
    const slit = line(eye, eyesDark, [[-.09, 0, -.008], [0, .033, -.016], [.09, 0, -.008]], .021, 8)
    const bead = oval(eye, eyesDark, 0, 0, 0, .086, .048, .053, .81, 16)
    bead.rotation.z = -.09 * s
    eyes.push({ eye, slit, bead })
    const node = group(torso, s * .406, .788, .468)
    node.rotation.order = 'ZXY'
    node.rotation.y = s * .59
    node.rotation.x = -.37
    mesh(node, earShell, matte)
    ears.push(node)
  }
  const feet = []
  for (const s of [-1, 1])
    for (const d of [-1, 1]) {
      const foot = group(torso)
      mesh(foot, pawShape, matte)
      feet.push({ s, d, foot })
    }
  const anchors = {
    head: group(torso, 0, .832, .217),
    face: group(head, 0, .208, .633),
    emote: group(torso, 0, 1, 0),
  }
  anchors.face.rotation.x = -.55
  return { torso, head, eyes, ears, feet, anchors }
}
// Copy the transform hierarchy only. The vertex buffers and materials
// of the prototype live for the lifetime of the scene.
const prototype = build()
function rig() {
  const torso = prototype.torso.clone()
  const lookup = new Map<T.Object3D, T.Object3D>()
  function index(a: T.Object3D, b: T.Object3D) {
    lookup.set(a, b)
    a.children.forEach((child, i) => index(child, b.children[i]))
  }
  index(prototype.torso, torso)
  const node = (original: T.Object3D) => lookup.get(original)!
  const mount = prototype.anchors
  return {
    torso,
    head: node(prototype.head),
    ears: prototype.ears.map(node),
    eyes: prototype.eyes.map(({ eye, slit, bead }) => ({ eye: node(eye), slit: node(slit), bead: node(bead) })),
    feet: prototype.feet.map((f) => ({ ...f, foot: node(f.foot) })),
    anchors: { head: node(mount.head), emote: node(mount.emote), face: node(mount.face) },
  }
}
const hatModels = new Map<number, T.Group>()
const seatYaw = new Map(slots.map((s) => [s.id, s.yaw]))
function getHat(id: number) {
  if (!hatModels.has(id)) hatModels.set(id, accessory(id))
  return hatModels.get(id)!.clone()
}
export class Capybara {
  root = new T.Group()
  walk = new Walk()
  pose = rig()
  shadow = stain(this.root, 0, 0.092, 0, 2.84, 2.87, 0.88)
  heartPaint = new T.MeshBasicMaterial({ color: 0xff8b9b, transparent: true, depthWrite: false })
  hearts = [0, 1, 2].map(() => mesh(this.pose.anchors.emote, heartShape, this.heartPaint))
  hat?: T.Group
  hatId = -1
  equipTime = -9
  phase = Math.random() * 5
  wave = -5
  love = -5
  stride = 0
  moving = 0
  lean = 0
  dip = 0
  angle = 0
  first = true
  constructor() {
    this.root.add(this.pose.torso)
  }
  equip(id: number, time: number) {
    const { anchors } = this.pose
    this.hat?.removeFromParent()
    this.hatId = id
    this.hat = id ? getHat(id) : undefined
    if (this.hat) (id === 7 ? anchors.face : anchors.head).add(this.hat)
    this.equipTime = this.first ? -5 : time
  }
  move(a: Avatar, now: number, dt: number) {
    const loc = this.root.position
    const approach = this.first ? 1 : 1 - Math.exp(-dt * 14)
    if (this.first) loc.set(a.x, a.y, a.z)
    else if (a.mode === 'walk') {
      this.walk.advance(loc, now)
      loc.y = mix(loc.y, a.y, approach)
    } else {
      loc.x = mix(loc.x, a.x, approach)
      loc.y = mix(loc.y, a.y, approach)
      loc.z = mix(loc.z, a.z, approach)
    }
    const side = a.cuddle && a.seat ? Math.sign(seatYaw.get(a.seat) ?? 0) : 0
    this.lean = mix(this.lean, side, this.first ? 1 : 1 - Math.exp(-dt * 2.3))
    this.dip = mix(this.dip, a.mode === 'soak' ? 1 : 0, approach)
    this.angle += Math.atan2(sin(a.yaw - this.angle), cos(a.yaw - this.angle)) * approach
    this.moving = mix(
      this.moving,
      a.mode === 'walk' || a.mode === 'enter' || a.mode === 'exit' ? 1 : 0,
      approach,
    )
    this.stride += dt * this.moving * 9.4
    this.first = false
  }
  update(a: Avatar, time: number, preview = false) {
    const { torso, head, eyes, ears, feet, anchors } = this.pose
    const loc = this.root.position
    const t = time + this.phase
    const water = a.mode === 'soak'
    const progress = ease(clamp((time - this.equipTime) / 1.08, 0, 1))
    if (this.hat) {
      const festive = christmasHats.includes(this.hatId)
      this.hat.position.y = festive ? 0 : 0.38 * (1 - progress)
      const scale = festive ? .82 + .18 * ease(clamp((time - this.equipTime) / .2, 0, 1)) : .001 + .999 * progress
      this.hat.scale.setScalar(scale)
    }
    const w = sin(this.stride) * this.moving
    const breath = sin(t * 1.76),
      wave = clamp((time - this.wave) / 1.9, 0, 1),
      hi = sin(pi * wave) ** 0.65
    const y = 0.874 + 0.012 * breath + 0.028 * this.dip * sin(t * 1.58) + 0.052 * Math.abs(w)
    torso.position.set(this.lean * 0.158, y, 0)
    torso.rotation.order = 'YXZ'
    torso.rotation.set(
      -0.061 * this.dip + sin(t * 0.91) * 0.014,
      this.angle,
      -w * 0.066 - this.lean * 0.122 + 0.052 * hi,
    )
    torso.scale.set(
      1 - 0.009 * breath - 0.025 * Math.abs(this.lean),
      1 + 0.015 * breath + 0.024 * Math.abs(w),
      1 - 0.005 * breath,
    )
    head.rotation.x = -.185 - .24 * this.dip - 0.13 * sin(pi * progress) + 0.03 * w
    // Follow the curved forehead as the muzzle lifts to soak or try on a hat.
    const liftAngle = -head.rotation.x - .185
    const eyeDepth = .546 - liftAngle * (.31 - .34 * liftAngle)
    anchors.face.position.z = eyeDepth + .076
    this.shadow.visible = loc.y > -0.02 && !water
    this.shadow.material.opacity = 0.95 - clamp(loc.y, 0, 0.7)
    const close =
      preview ||
      a.cuddle ||
      (water && sin(t * 0.72) < 0.63) ||
      sin(t * 1.34) > 0.97 ||
      time - this.love < 2.4
    for (let i = 0; i < eyes.length; i++) {
      const { eye, slit, bead } = eyes[i]
      eye.position.z = eyeDepth
      slit.visible = close
      bead.visible = !close
      bead.scale.y = .046 + sin(t * 2) * .004
      ears[i].rotation.z = (i ? -0.38 : 0.38) + sin(8 * t) * Math.max(0, sin(t * 1.09) - 0.82)
    }
    const paw = this.lean > 0 ? -1 : 1
    for (let i = 0; i < feet.length; i++) {
      const { foot, s, d } = feet[i]
      const step = w * s * d
      const lift = d === 1 && s === paw ? hi : 0
      foot.position.set(
        s * ((d === 1 ? .472 : .503) + lift * (0.359 + 0.091 * sin(6 * pi * wave))),
        -.701 + Math.max(0, step) * 0.147 + lift * 0.924,
        d * .646 - .077 + step * 0.12 + lift * 0.101,
      )
      foot.rotation.x = 0.35 * step
      foot.rotation.z = s * lift * (-0.5 + 0.4 * sin(6 * pi * wave))
    }
    const age = time - this.love
    anchors.emote.position.y = this.hatId && this.hatId !== 7 ? 1.52 : 1.11
    anchors.emote.quaternion.copy(torso.quaternion).invert()
    this.heartPaint.opacity = clamp((2.8 - age) * 2, 0, 1)
    for (let i = 0; i < this.hearts.length; i++) {
      const h = this.hearts[i]
      const u = (age - i * 0.29) / 2.21
      h.visible = u > 0 && u < 1
      if (!h.visible) continue
      h.position.set(
        (i === 0 ? 0 : i === 1 ? -1 : 1) * (0.24 + u * 0.24) + 0.07 * sin(u * 6),
        u * 1.17,
        0,
      )
      h.rotation.set(-0.6, 0, 0.16 * sin(5 * u + i))
      h.scale.setScalar((i ? 0.147 : 0.219) * Math.min(1, u * 7) * (1 - u ** 3))
    }
  }
}
