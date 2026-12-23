import * as T from 'three'
import { night } from './night'
import { accessory } from './accessories'
import { batch, cos, group, line, mesh, oval, pi, plush, rounded, sin, stain } from './model'
import { type Avatar, christmasHats, clamp, ease, mix, slots } from '../../shared/world'
import { Walk } from '../walk'

function velvet(color: number, emissive = 0) {
  const fur = new T.MeshStandardMaterial({ color, emissive, map: plush, roughness: 1 })
  fur.onBeforeCompile = (shader) => {
    // Local coordinates keep the soft fill on the cheeks as the character turns.
    const varying = 'varying float vFaceFill;\n'
    shader.vertexShader = varying + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vFaceFill = smoothstep(.12, .8, position.z) * smoothstep(-.48, .22, position.y);`,
    )
    shader.uniforms.coat = { value: new T.Vector3(night.fur.faceFill, night.fur.rim, night.fur.pile) }
    shader.uniforms.warmFill = { value: new T.Color(night.fill.color).multiplyScalar(night.fill.fur) }
    shader.fragmentShader = varying + 'uniform vec3 coat, warmFill;\n' + shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
    vec3 pile=texture2D(map,vMapUv*3.).rgb;
    diffuseColor.rgb*=1.+coat.z*(pile-.9);
   `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
     // Smooth velvet roll-off, stable in motion without screen-space grain.
     float edge=1.-clamp(normal.z,0.,1.);
     vec3 rim=mix(vec3(.52,.29,.12),vec3(.18,.17,.38),smoothstep(-.55,.8,normal.x));
     outgoingLight+=diffuseColor.rgb*vec3(.18,.28,.36)*vFaceFill*coat.x;
     outgoingLight+=vec3(.07,.031,.023)*(1.-smoothstep(.15,.61,outgoingLight.r));
     // A broad warm shoulder on the matte coat, leaving the cool rim visible.
     float wrap=smoothstep(-.52,.92,dot(normal,vec3(-.48,.49,.73)));
     outgoingLight+=warmFill*wrap*(.2+.8*diffuseColor.r);
     outgoingLight+=rim*edge*edge*coat.y;
     #include <opaque_fragment>`,
      )
  }
  return fur
}
const fur = velvet(night.fur.color),
  muzzleFur = velvet(0xb3673c, 0x522810),
  coffee = velvet(0x95502e),
  ear = velvet(0xab612d),
  ink = 0x351815
// The cheeks, forehead, back and belly share one continuous pear-shaped surface.
const bodyShape = rounded(0.88, 40, (a) => {
  const width = 1 - 0.157 * a.y
  a.x *= width * 0.916
  a.z *= width * 1.034
  a.z += a.y * 0.133 - 0.045
  a.y *= 0.827
})
const muzzle = rounded(0.71, 32, (a) => {
  a.x *= 1 - 0.086 * a.y
})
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
  mesh(torso, bodyShape, fur)
  const head = group(torso, 0, 0.38, 0.877)
  head.rotation.x = -0.32
  const mask = group(head)
  mesh(mask, muzzle, muzzleFur, 0, -0.009, 0.094).scale.set(0.35, 0.312, 0.159)
  for (const s of [-1, 1]) {
    oval(mask, ink, 0.117 * s, 0.105, 0.24, 0.044, 0.05, 0.02).rotation.z = -0.28 * s
    oval(mask, 0xff987f, s * 0.626, -0.036, -0.168, 0.109, 0.06, 0.031).rotation.y = s * 0.66
    line(
      mask,
      ink,
      [
        [0, -0.119, 0.245],
        [s * 0.056, -0.16, 0.238],
        [s * 0.119, -0.142, 0.238],
      ],
      0.013,
    )
  }
  line(
    mask,
    ink,
    [
      [0, 0.048, 0.255],
      [0, -0.128, 0.247],
    ],
    0.013,
  )
  batch(mask)
  const eyes = [],
    ears = []
  for (const s of [-1, 1]) {
    const eye = group(head, s * 0.479, 0.13, -0.068)
    eye.rotation.y = 0.52 * s
    const slit = group(eye)
    line(
      slit,
      ink,
      [
        [-0.096, 0, 0],
        [0, 0.034, 0.016],
        [0.096, 0, 0],
      ],
      0.024,
    )
    for (const d of [-1, 1]) oval(slit, ink, d * 0.095, 0, 0, 0.024)
    batch(slit)
    const bead = oval(eye, ink, 0, 0, 0.027, 0.055, 0.063, 0.041)
    eyes.push({ slit, bead })
    const node = group(torso, s * 0.568, 0.708, 0.173)
    oval(node, ear, 0, 0, 0, 0.139, 0.163, 0.106, 1, 14)
    oval(node, coffee, 0, -0.012, 0.043, 0.104, 0.117, 0.078, 1, 14)
    batch(node)
    ears.push(node)
  }
  const tuft = group(torso, 0, 0.803, 0.195)
  for (const s of [-1, 0, 1])
    oval(tuft, fur, 0.073 * s, 0.024, 0.03, 0.05, 0.096, 0.045, 1, 12).rotation.z = -s * 0.91 - 0.19
  batch(tuft)
  const feet = []
  for (const s of [-1, 1])
    for (const d of [-1, 1]) {
      const foot = group(torso, s * 0.46, -0.642, d * 0.563 - 0.07)
      oval(foot, coffee, 0, 0, 0, 0.161, 0.221, 0.177, 0.88, 14)
      for (let i = -1; i <= 1; i++)
        oval(foot, coffee, i * 0.068, -0.146, 0.081, 0.058, 0.076, 0.096, 0.88, 8)
      batch(foot)
      feet.push({ s, d, foot })
    }
  const anchors = {
    head: group(torso, 0, 0.812, 0.185),
    face: group(head, 0, 0.119, 0.023),
    back: group(torso, 0, 0.53, -0.693),
    neck: group(torso, 0, 0, 0.963),
    emote: group(torso, 0, 1, 0),
  }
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
    eyes: prototype.eyes.map(({ slit, bead }) => ({ slit: node(slit), bead: node(bead) })),
    feet: prototype.feet.map((f) => ({ ...f, foot: node(f.foot) })),
    anchors: { head: node(mount.head), emote: node(mount.emote), face: node(mount.face) },
  }
}
const hatModels = new Map<number, T.Group>()
const seatYaw = new Map(slots.map((s) => [s.id, s.yaw]))
const glasses = 7

// Shade the existing opaque surface so the light stays inside the silhouette,
// even while the wearer turns or another bather crosses in front.
function headGlow(shader: T.WebGLProgramParametersWithUniforms) {
  const { tint, core, edge } = night.headGlow
  shader.uniforms.glowTint = { value: new T.Color(tint) }
  shader.uniforms.glowGain = { value: new T.Vector2(core, edge) }
  shader.fragmentShader = 'uniform vec3 glowTint;\nuniform vec2 glowGain;\n' + shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `float feather = 1. - smoothstep(.14, .93, abs(normal.z));
     vec3 pigment = diffuseColor.rgb;
     // Preserve small dark details such as the duck's eyes and the citrus stem.
     float peak = max(max(pigment.r, pigment.g), pigment.b);
     float mask = smoothstep(.08, .29, peak);
     vec3 haze = mix(pigment / max(.5, peak), glowTint, .07 + .29 * feather);
     float gain = (glowGain.x + glowGain.y * feather) * (.8 + .2 * normal.y);
     outgoingLight += haze * mask * gain * max(vec3(0.), 1. - outgoingLight);
     #include <opaque_fragment>`,
  )
}

function getHat(id: number) {
  let hat = hatModels.get(id)
  if (!hat) {
    hat = accessory(id)
    // batch() creates separate materials for this prototype. The rack, towels
    // and floating citrus keep their original materials.
    if (id !== glasses) {
      for (const part of hat.children)
        if (part instanceof T.Mesh && part.material instanceof T.MeshStandardMaterial)
          part.material.onBeforeCompile = headGlow
    }
    hatModels.set(id, hat)
  }
  return hat.clone()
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
    if (this.hat) (id === glasses ? anchors.face : anchors.head).add(this.hat)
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
    const yaw = this.walk.yaw ?? a.yaw
    this.angle += Math.atan2(sin(yaw - this.angle), cos(yaw - this.angle)) * approach
    this.moving = mix(
      this.moving,
      (a.mode === 'walk' && !this.walk.arrived) || a.mode === 'enter' || a.mode === 'exit' ? 1 : 0,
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
    head.rotation.x = -0.39 - 0.09 * this.dip - 0.13 * sin(pi * progress) + 0.03 * w
    this.shadow.visible = loc.y > -0.02 && !water
    this.shadow.material.opacity = night.shadow.foot - clamp(loc.y, 0, 0.7)
    const close =
      preview ||
      a.cuddle ||
      (water && sin(t * 0.72) < 0.63) ||
      sin(t * 1.34) > 0.97 ||
      time - this.love < 2.4
    for (let i = 0; i < eyes.length; i++) {
      const { slit, bead } = eyes[i]
      slit.visible = close
      bead.visible = !close
      bead.scale.y = 0.053 + sin(t * 2) * 0.007
      ears[i].rotation.z = (i ? -0.38 : 0.38) + sin(8 * t) * Math.max(0, sin(t * 1.09) - 0.82)
    }
    const paw = this.lean > 0 ? -1 : 1
    for (let i = 0; i < feet.length; i++) {
      const { foot, s, d } = feet[i]
      const step = w * s * d
      const lift = d === 1 && s === paw ? hi : 0
      foot.position.set(
        s * (0.46 + lift * (0.359 + 0.091 * sin(6 * pi * wave))),
        -0.642 + Math.max(0, step) * 0.147 + lift * 0.924,
        d * 0.563 - 0.07 + step * 0.12 + lift * 0.101,
      )
      foot.rotation.x = 0.35 * step
      foot.rotation.z = s * lift * (-0.5 + 0.4 * sin(6 * pi * wave))
    }
    const age = time - this.love
    anchors.emote.position.y = this.hatId && this.hatId !== glasses ? 1.52 : 1.11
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
