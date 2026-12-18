import * as T from 'three'
import { giftBox } from '../../shared/world'
import { batch, box, cyl, glow, group, line, mesh, oval, pi, ring, stain } from './model'

// Round the tips of each bough and fold the hem back under the canopy.
function canopy(tree: T.Group, y: number, radius: number, height: number, green: number) {
  const geo = new T.CylinderGeometry(0.01, 1, 1, 80, 4, true)
  const pos = geo.attributes.position
  const profile = [.01, .6, .96, 1, .84]
  for (let i = 0; i < pos.count; i++) {
    const row = Math.floor(i / 81)
    const angle = i % 81 * pi / 40
    const lobe = Math.sqrt(.5 + .5 * Math.cos(10 * angle))
    const r = radius * profile[row] * (.935 + .065 * lobe)
    const h = [height, height * .44, .14, .055, .01][row]
    pos.setXYZ(i, r * Math.sin(angle), h - .105 * lobe * profile[row], r * Math.cos(angle))
  }
  geo.computeVertexNormals()
  // Local fill on the needles only, keeping the surrounding plants in shadow.
  const needles = new T.MeshStandardMaterial({
    color: green, emissive: green, emissiveIntensity: .34, roughness: 1,
  })
  geo.setAttribute('color', new T.BufferAttribute(new Float32Array(pos.count * 3).fill(1), 3))
  needles.vertexColors = true
  mesh(tree, geo, needles, 0, y, 0)
  cyl(tree, 0x223e26, 0, y - .04, 0, radius * .85, .085, .28, 20)
}

function topper(tree: T.Group) {
  const star = group(tree, 0, 3.33, 0)
  star.rotation.x = -.55
  const points = []
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? .134 : .27
    points.push(new T.Vector2(r * Math.sin(i * pi / 5), r * Math.cos(i * pi / 5)))
  }
  mesh(star, new T.ShapeGeometry(new T.Shape(points)), new T.MeshBasicMaterial({ color: 0xffaa39 }))
  const facets = [0xffda68, 0xffed9a].map(color => new T.MeshBasicMaterial({ color }))
  for (let i = 0; i < 10; i++) {
    const a = points[i], b = points[(i + 1) % 10]
    const face = new T.BufferGeometry()
    face.setAttribute('position', new T.Float32BufferAttribute([
      0, 0, .09, b.x * .88, b.y * .88, .01, a.x * .88, a.y * .88, .01,
    ], 3))
    mesh(star, face, facets[i % 2])
  }
  glow(star, 0, 0, .11, .84, .84, .26, 0xffc552)
}

export function christmas(fixed: T.Object3D, root: T.Object3D, targets: T.Object3D[]) {
  const tree = group(fixed, giftBox.x - .37, 0, giftBox.z - .76)
  stain(tree, 0, .016, 0, 2.6, 1.9, .56)
  cyl(tree, 0x805033, 0, .86, 0, .19, 1.14, .23, 12)
  cyl(tree, 0x794a33, 0, .245, 0, .47, .49, .36, 16)
  ring(tree, 0x925636, 0, .49, 0, .459, .054, 20)
  cyl(tree, 0x422720, 0, .5, 0, .42, .02)
  canopy(tree, 1.34, 1.045, 1.25, 0x447d53)
  canopy(tree, 1.85, .84, 1.08, 0x5d995e)
  canopy(tree, 2.31, .616, .93, 0x88b961)
  topper(tree)

  const gold = 0xffca67
  // Keep the bulb cores in the static pass. Only halo opacity changes.
  const lights = group(root, tree.position.x, 0, tree.position.z)
  lights.visible = false
  const halos: T.Sprite[] = []
  const bulb = new T.MeshBasicMaterial({ color: 0xffe39a })
  for (const [base, radius, slope, tilt] of [
    [1.34, 1.045, 1.25, .035], [1.85, .84, 1.08, .115], [2.31, .616, .93, 0],
  ]) {
    const cord = []
    for (let i = -12; i <= 12; i++) {
      const a = i * .101
      const h = .164 + tilt * Math.sin(a) + .065 * a * a
      const r = radius * (1 - h / slope) + .078
      const x = Math.sin(a) * r, z = Math.cos(a) * r, y = base + h
      cord.push([x, y, z])
      if (i % 4 || (base > 2 && i % 8 === 0)) continue
      if ((i === -8 && base < 2) || i === (base > 2 ? 4 : 8)) {
        oval(tree, base === 1.85 && i > 0 ? gold : 0xcc3529, x, y, z, .085)
        oval(tree, 0xffc175, x - .028, y + .06, z + .055, .016)
      } else {
        const size = i % 3 ? .054 : .036
        oval(tree, bulb, x, y, z, size)
        halos.push(glow(lights, x, y + .047, z + .069, size * 11, size * 11, .55, 0xffba47))
      }
    }
    if (base < 2) line(tree, 0xc39559, cord, .009, 32)
  }
  // A little snowman and loose baubles, all part of the static scenery.
  const snow = group(tree, -.54, 0, .68)
  oval(snow, 0xfff4df, 0,.23,0,.25)
  oval(snow, 0xfff4df, 0,.56,0,.195)
  cyl(snow, 0x9f3433, 0,.4,0,.196,.086)
  for (const s of [-1,1]) oval(snow, 0x432721, s*.076,.61,.17,.025)
  oval(snow, 0xee8225, 0,.556,.206,.035,.035,.085)
  oval(tree, gold, -.22,.12,.85,.12)
  oval(tree, 0xbc433a, -.36,.09,.98,.09)

  const gift = group(tree, .37, 0, .76)
  box(gift, 0xbb3536, 0,.25,0,.76,.5,.61)
  box(gift, 0xda5142, 0,.55,0,.81,.16,.66)
  box(gift, gold, 0,.32,0,.132,.64,.67,.012)
  box(gift, gold, 0,.63,0,.8,.025,.115,.01)
  for (const s of [-1,1])
    line(gift, gold, [[0,.66,0],[s*.18,.82,0],[s*.26,.71,0],[0,.66,0]], .043)
  oval(gift, gold, 0,.692,0,.083)
  // Raycast only the merged visible wrapping and bow, including the bow's gaps.
  batch(gift)
  for (const part of gift.children) {
    part.userData.gift = true
    targets.push(part)
  }
  return (time: number) => {
    lights.visible = fixed.visible
    if (!lights.visible) return
    for (let i = 0; i < halos.length; i++) {
      const pulse = Math.sin(time * 1.62 + i * 2.4)
      halos[i].material.opacity = .55 + .41 * pulse
    }
  }
}
