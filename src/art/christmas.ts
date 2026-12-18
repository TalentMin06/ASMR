import * as T from 'three'
import { batch, box, cyl, glow, group, line, mesh, oval, pi, stain } from './model'

export function christmas(fixed: T.Object3D, targets: T.Object3D[]) {
  const tree = group(fixed, -9.56, 0, -1.76)
  stain(tree, 0, .016, 0, 2.6, 1.9, .56)
  cyl(tree, 0x805033, 0, .48, 0, .22, .96, .27, 10)
  const gold = 0xffca67
  for (const [y, radius, green] of [
    [1.14, 1.04, 0x32664f], [1.56, .86, 0x3d785d], [1.96, .648, 0x498563],
  ]) {
    cyl(tree, green, 0, y + .56, 0, .055, 1.12, radius, 11)
    cyl(tree, 0x214d3d, 0, y - .045, 0, radius, .09, radius * .83, 11)
    for (let i = -2; i <= 2; i++) {
      const a = i * .58 + (y > 1.3 && y < 1.8 ? .2 : -.1)
      const h = .14 + i * i * .044
      const r = radius * (1 - h / 1.12) + .034
      const x = Math.sin(a) * r, z = Math.cos(a) * r
      if (i % 2) {
        oval(tree, i < 0 ? 0xc04436 : gold, x, y + h, z, .095,.103,.095,1,10)
      } else {
        oval(tree, 0xffe5a0, x, y + h, z, .052)
        glow(tree, x, y + h + .035, z + .06, .29,.29,.38,0xffcc76)
      }
    }
  }
  const star = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? .104 : .225
    const x = r * Math.sin(i * pi / 5), y = r * Math.cos(i * pi / 5)
    if (i) star.lineTo(x, y)
    else star.moveTo(x, y)
  }
  star.closePath()
  mesh(tree, new T.ExtrudeGeometry(star, { depth: .06, bevelSize: .012, bevelThickness: .015 }), gold, 0, 3.18)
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
}
