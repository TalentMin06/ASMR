import * as T from 'three'
import {
  batch,
  box,
  cos,
  cyl,
  group,
  line,
  mat,
  mesh,
  oval,
  pi,
  plush,
  ring,
  rounded,
  sin,
  tau,
  timber,
} from './model'

const linen = mat(0xfff6e3, plush)
export function towel(p: T.Object3D, x: number, y: number, z: number) {
  const g = group(p, x, y, z)
  for (let i = 0; i < 2; i++) {
    box(g, linen, 0, i * 0.106 + 0.06, 0, 0.77, 0.132, 0.48, 0.06, 3).rotation.y = 0.07 * i
    for (const s of [-1, 1])
      box(g, mat(0xb1cebd, plush), s * 0.26, i * 0.106 + 0.06, 0, 0.037, 0.134, 0.487, 0.017, 2)
  }
  return g
}
export function citrus(p: T.Object3D, x: number, y: number, z: number, k = 1) {
  const g = group(p, x, y, z)
  g.scale.setScalar(k)
  oval(g, mat(0xff8b0b, plush, 0.48), 0, 0.181, 0, 0.236, 0.205, 0.231, 0.94)
  cyl(g, 0x674522, 0, 0.389, 0, 0.016, 0.084)
  oval(g, 0x639836, 0.107, 0.424, 0, 0.139, 0.04, 0.074).rotation.z = -0.2
  return g
}
export function flower(p: T.Object3D, x: number, y: number, z: number, k = 1) {
  const g = group(p, x, y, z)
  g.scale.setScalar(k)
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5
    oval(g, 0xff91a5, sin(a) * 0.139, cos(a) * 0.139, 0, 0.109, 0.14, 0.06).rotation.z = -a
  }
  oval(g, 0xffc332, 0, 0, 0.055, 0.096, 0.096, 0.071)
  g.rotation.x = -0.45
  return g
}
export function accessory(id: number) {
  const g = new T.Group()
  const cocoa = 0x412524
  switch (id) {
    case 0:
      cyl(g, timber(0xcd8749), 0, 0.042, 0, 0.49, 0.084, 0.46)
      ring(g, timber(0x975926), 0, 0.092, 0, 0.464, 0.033)
      break
    case 1:
      citrus(g, 0, 0, 0)
      break
    case 2:
      towel(g, 0, 0, 0)
      break
    case 3:
      line(
        g,
        0x65973a,
        [
          [0, 0, 0],
          [-0.025, 0.19, 0],
          [0, 0.34, 0],
        ],
        0.025,
      )
      for (const s of [-1, 1])
        oval(g, s > 0 ? 0x91cb43 : 0x72b849, 0.155 * s, 0.392, 0, 0.206, 0.072, 0.098).rotation.z =
          0.46 * s
      break
    case 4:
      flower(g, 0, 0.22, 0, 0.93)
      oval(g, 0x8fb946, 0.18, 0.061, 0, 0.148, 0.066, 0.057).rotation.z = 0.42
      break
    case 5:
      oval(g, 0xffbc13, 0, 0.132, -0.046, 0.22, 0.16, 0.26)
      oval(g, 0xffd329, 0, 0.305, 0.074, 0.181)
      for (const s of [-1, 1]) {
        oval(g, cocoa, s * 0.085, 0.337, 0.226, 0.023)
        oval(g, 0xffad08, s * 0.189, 0.138, -0.03, 0.055, 0.075, 0.145)
      }
      oval(g, 0xff7315, 0, 0.275, 0.257, 0.099, 0.041, 0.075)
      g.rotation.y = -0.32
      break
    case 6:
      mesh(
        g,
        rounded(1, 24, (a) => {
          a.x *= 1 + a.y * 0.24
          a.z *= 1 + a.y * 0.24
        }),
        0xdc3546,
        0,
        0.222,
        0,
      ).scale.set(0.198, 0.246, 0.198)
      for (let i = 0; i < 9; i++)
        oval(
          g,
          0xffe399,
          0.168 * sin(i * 2.4),
          0.18 + (i % 2) * 0.11,
          0.168 * cos(i * 2.4),
          0.014,
          0.023,
          0.015,
        )
      for (let i = 0; i < 6; i++)
        oval(g, 0x5a9635, 0.095 * sin(i), 0.425, 0.095 * cos(i), 0.057, 0.045, 0.102).rotation.y = i
      break
    case 7:
      for (const s of [-1, 1]) {
        const rim = ring(g, cocoa, s * 0.457, 0, 0, 0.192, 0.021, 36)
        rim.rotation.set(0, s * 0.4, 0)
        line(
          g,
          cocoa,
          [
            [s * 0.634, 0, -0.075],
            [s * 0.757, 0, -0.13],
            [s * 0.843, -0.014, -0.47],
          ],
          0.018,
        )
      }
      line(
        g,
        cocoa,
        [
          [-0.285, 0, 0.069],
          [0, 0.061, 0.16],
          [0.285, 0, 0.069],
        ],
        0.017,
      )
      break
    case 8:
      oval(g, mat(0xd6644e, plush), 0, 0.088, 0, 0.438, 0.338, 0.409)
      ring(g, mat(0xffb27d, plush), 0, 0.095, 0, 0.411, 0.075)
      for (let i = 0; i < 22; i++)
        oval(
          g,
          0xffb282,
          0.438 * sin((i * tau) / 22),
          0.095,
          0.438 * cos((i * tau) / 22),
          0.049,
          0.078,
          0.05,
          1,
          10,
        )
      oval(g, linen, 0, 0.445, 0, 0.122)
      break
    case 11: {
      // One continuous tapered crown, bending from the cuff to the pom-pom.
      // Each cross-section specifies its centre, radius and clockwise tilt.
      const sections = [
        [0, .08, .355, 0], [0, .2, .35, .04], [.012, .34, .289, .18],
        [.065, .47, .215, .48], [.155, .54, .153, 1.02],
        [.26, .556, .112, 1.73], [.36, .504, .083, 2.39], [.412, .39, .05, 2.93],
      ]
      const sides = 24
      const crown = new T.CylinderGeometry(1, 1, 1, sides, sections.length - 1, true)
      const pos = crown.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const [x, y, radius, tilt] = sections[sections.length - 1 - Math.floor(i / (sides + 1))]
        const offset = radius * pos.getX(i)
        pos.setXYZ(i, x + offset * cos(tilt), y - offset * sin(tilt), radius * pos.getZ(i))
      }
      crown.computeVertexNormals()
      mesh(g, crown, 0xc93235)
      oval(g, linen, 0, .095, 0, .422, .116, .422, .57, 24)
      oval(g, linen, .418, .367, .012, .136)
      break
    }
    case 12:
      for (const s of [-1, 1]) {
        const horn = group(g)
        horn.rotation.y = s < 0 ? pi : 0
        const caramel = 0xa96232
        line(horn, caramel, [[.17,0,0],[.27,.25,0],[.53,.4,0],[.58,.61,0]], .062)
        oval(horn, caramel, .58,.61,0,.062)
        line(horn, caramel, [[.4,.34,0],[.36,.46,0],[.36,.57,0]], .055)
        oval(horn, caramel, .36,.57,0,.055)
        oval(horn, 0xb33131, .19,.066,.06,.087)
      }
      break
    case 13: {
      const cane = group(g)
      cane.rotation.z = -.34
      cane.position.x = -.13
      for (let i = 0; i < 6; i++)
        cyl(cane, i % 2 ? linen : 0xc83035, 0, .05 + i * .1, 0, .078, .102, .078, 12)
      for (let i = 0; i < 6; i++) {
        const arc = new T.TorusGeometry(.168, .078, 10, 5, pi / 6)
        mesh(cane, arc, i % 2 ? 0xc83035 : linen, -.168, .6, 0).rotation.z = i * pi / 6
      }
      oval(cane, 0xc83035, -.336,.6,0,.078)
      break
    }
    case 10: {
      const cream = mat(0xfff8e8, plush)
      for (let i = 0; i < 6; i++) {
        const a = i * tau / 6
        oval(g, cream, sin(a) * .253, .106, cos(a) * .253, .176, .17, .176, 1, 14)
        oval(g, 0xfffdf6, sin(a + .48) * .34, .2, cos(a + .48) * .34, .068, .068, .068, 1, 10)
      }
      oval(g, cream, 0, .23, 0, .239, .216, .239)
      oval(g, 0xfffdf6, -.117, .416, .045, .079)
      break
    }
    case 9:
      oval(g, linen, 0, 0.16, 0, 0.17)
      oval(g, linen, 0, 0.39, 0, 0.139)
      ring(g, 0xd64946, 0, 0.285, 0, 0.131, 0.033)
      cyl(g, 0x78413e, 0, 0.528, 0, 0.072, 0.099, 0.094).rotation.z = 0.17
      for (const s of [-1, 1]) oval(g, cocoa, s * 0.053, 0.413, 0.131, 0.016)
      oval(g, 0xf9730b, 0, 0.38, 0.158, 0.024, 0.023, 0.064)
  }
  batch(g)
  return g
}
export const rackItems = [[9, 8, 5], [4, 1, 6], [2, 3, 7], [0]]
export function itemPosition(row: number, col: number) {
  const id = rackItems[row][col]
  return { id, x: row === 3 ? 0 : (col - 1) * 0.91, y: 2.67 - row * 0.806, z: row === 3 ? 0.85 : 0.41 }
}
