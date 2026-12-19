import * as T from 'three'

const { sin, cos } = Math
const V = T.Vector3
// A single moonward fill, evaluated when building the meshes. Indoor lights
// and shadows never affect the outdoor palette.
const moon = new V(-.58, .76, .31).normalize()

// Rows run from crest to foot. Sharing rows between snow and rock closes
// the lip without overlapping surfaces. Each depth layer ends up in one mesh.
class Terrain {
  private vertices: number[] = []
  private colors: number[] = []

  strip(rows: T.Vector3[][], dark: number, light: number, facet: number, ridge = false) {
    const normals = rows.map(row => row.map(() => new V()))
    const faces: [number, number, number, number, number, number, T.Vector3][] = []
    const n = rows[0].length
    const face = (a: number, i: number, b: number, j: number, c: number, k: number) => {
      const normal = new T.Triangle(rows[a][i], rows[b][j], rows[c][k]).getNormal(new V())
      normals[a][i].add(normal)
      normals[b][j].add(normal)
      normals[c][k].add(normal)
      faces.push([a, i, b, j, c, k, normal])
    }
    for (let r = 0; r < rows.length - 1; r++) {
      for (let i = 0; i < n - 1; i++) {
        const j = i + 1
        face(r, i, r + 1, i, r, j)
        face(r, j, r + 1, i, r + 1, j)
      }
    }
    const shade = new T.Color(dark)
    const snow = new T.Color(light)
    const tint = new T.Color()
    for (const row of normals) for (const normal of row) normal.normalize()
    const incline = ridge ? rows[0].map((_, i, crest) =>
      crest[Math.min(n - 1, i + 1)].clone().sub(crest[Math.max(0, i - 1)]).normalize().y) : null
    const emit = (r: number, i: number, faceNormal: T.Vector3) => {
      const p = rows[r][i]
      const normal = normals[r][i]
      const fill = T.MathUtils.lerp(normal.dot(moon), faceNormal.dot(moon), facet)
      // Raking light picks out the left edge of each snowy ridge.
      const exposure = incline ? .38 + .78 * incline[i] + .18 * fill : fill
      tint.copy(shade).lerp(snow, T.MathUtils.clamp(exposure, 0, 1))
      this.vertices.push(p.x, p.y, p.z)
      this.colors.push(tint.r, tint.g, tint.b)
    }
    for (const [a, i, b, j, c, k, normal] of faces) {
      emit(a, i, normal)
      emit(b, j, normal)
      emit(c, k, normal)
    }
  }

  // Join fine snow contours to much wider planar faces below. A whole fan
  // uses the same normal, so the ice detail does not create stripes of rock.
  flank(lip: T.Vector3[], foot: T.Vector3[], steps: number, dark: number, light: number) {
    const emit = (p: T.Vector3, color: T.Color) => {
      this.vertices.push(p.x, p.y, p.z)
      this.colors.push(color.r, color.g, color.b)
    }
    const shadow = new T.Color(dark), lit = new T.Color(light)
    const shade = (a: T.Vector3, b: T.Vector3, c: T.Vector3) => {
      const normal = new T.Triangle(a, b, c).getNormal(new V())
      return shadow.clone().lerp(lit, T.MathUtils.clamp((normal.dot(moon) - .3) * 1.26, .02, .94))
    }
    let previous = foot[0]
    for (let i = 0; i < lip.length - 1; i += steps) {
      const j = i + steps
      const apex = foot[i].clone().lerp(foot[j], .5)
      const face = shade(lip[i], apex, lip[j])
      const slope = shade(lip[i], previous, apex)
      emit(lip[i], slope)
      emit(previous, slope)
      emit(apex, slope)
      for (let k = i; k < j; k++) {
        emit(lip[k], face)
        emit(apex, face)
        emit(lip[k + 1], face)
      }
      previous = apex
    }
    const end = lip.length - 1
    const side = shade(lip[end], previous, foot[end])
    emit(lip[end], side)
    emit(previous, side)
    emit(foot[end], side)
  }

  geometry() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    return geo
  }
}

// Control points carry elevation and the extent of snow along the ridge.
// The last two coordinates spread the foothills and fold the face in depth.
type Knot = [x: number, height: number, snow: number, toe: number, relief: number]
const far: Knot[] = [
  [-13, 1.9, .22, -14, 2], [-10.6, 2.94, .46, -11, 2.8], [-9.3, 2.48, .15, -9, 2], [-7.6, 2.82, .38, -8, 3],
  [-5.9, 2.28, .16, -6.5, 2], [-4.2, 2.66, .32, -4.8, 2.7], [-3.2, 2.48, .14, -2.6, 2.1], [-2.35, 2.2, .05, -2.3, 2],
  [-.74, 2.9, .46, -1.4, 2.6], [.18, 2.61, .3, 1.6, 2], [1.37, 2.13, .15, 2.2, 2.5], [3.7, 2.39, .19, 3.4, 2],
  [5.91, 2.89, .43, 5.6, 3.3], [6.8, 2.67, .32, 7.7, 2.4], [8.6, 2.3, .08, 8.4, 2.3], [10.4, 2.83, .25, 10, 3], [13, 2.32, .1, 13, 2],
]
const near: Knot[] = [
  [-13, 1.67, .06, -14, 1.8], [-10.2, 2.21, .18, -11.5, 2.5], [-9.5, 2.39, .24, -10.8, 2],
  [-8.14, 2.94, .44, -9.7, 3], [-7.5, 3.04, .66, -8.8, 2.2], [-6.6, 2.66, .32, -5, 2.9],
  [-5.26, 1.96, .04, -4.55, 2], [-4.18, 2.2, .16, -3.6, 2.6], [-3.66, 2.12, .06, -1.96, 1.9],
  [-2.12, 1.52, .018, -1.68, 1.4], [-1.4, 1.48, .012, -1.43, 1.6], [-.24, 1.95, .1, -1.09, 2.4],
  [.6, 2.2, .24, -.44, 1.7], [1.64, 2.84, .48, .32, 3], [2.3, 3.13, .79, 1.54, 2.1], [2.85, 3.02, .7, 4.18, 3.4],
  [3.62, 2.63, .39, 5.1, 2], [4.26, 2.48, .27, 5.95, 2.9], [5.82, 1.67, .02, 6.4, 1.5],
  [6.94, 2.19, .19, 6.78, 2.6], [7.74, 2.58, .49, 7.43, 2], [8.37, 2.43, .34, 9.98, 2.6],
  [10.08, 1.67, .03, 10.8, 1.7], [13, 2.27, .18, 13, 2.1],
]

export function mountains(distant: boolean) {
  const terrain = new Terrain()
  const knots = distant ? far : near
  const path = new T.CatmullRomCurve3(knots.map(([x, h, d]) => new V(x, h, d)))
  const steps = distant ? 6 : 12
  const crest = path.getPoints((knots.length - 1) * steps)
  const toe = crest.map((_, i) => {
    const j = Math.min(knots.length - 2, Math.floor(i / steps))
    const u = i / steps - j
    return new V(T.MathUtils.lerp(knots[j][3], knots[j + 1][3], u), -.2,
      T.MathUtils.lerp(knots[j][4], knots[j + 1][4], u))
  })
  const edge = crest.map(({ x, y, z }) => {
    const tongue = (.5 + .5 * sin(8.5 * x + sin(x * 3))) ** 3
    return Math.max(.003, z * (.65 + .45 * tongue + .14 * cos(23 * x) + .07 * sin(47 * x))) / (y + .2)
  })
  const row = (drop: number, round: number) =>
    crest.map(({ x, y }, i) => {
      const p = new V(x, y, .14 * sin(x * 1.9))
      p.lerp(toe[i], edge[i] * drop)
      p.z += round * edge[i]
      return p
    })
  const lip = row(1, 0)
  const rock = distant ? [0x35496f, 0x5a7299] : [0x17223f, 0x3b5078]
  const ice = distant ? [0x53658c, 0x93abd1] : [0x354a72, 0xe2e2ec]
  terrain.strip([row(-.06, -.6), row(0, 0), row(.37, .32), row(.91, .14), lip],
    ice[0], ice[1], .58, true)
  terrain.flank(lip, toe, steps, rock[0], rock[1])
  return terrain.geometry()
}

function slope(terrain: Terrain, profile: (x: number) => number, z: number, dark: number, light: number, rim = false) {
  const rows = [0, rim ? .24 : .11, .36, .69, 1].map(t => Array.from({ length: 53 }, (_, i) => {
    const x = (i - 26) / 2 + t * .24 * sin(i)
    return new V(x, profile(x) - t * t * 1.7, z + t * (1.36 + .24 * cos(x * 2)))
  }))
  if (rim) {
    terrain.strip(rows.slice(0, 2), 0xb7c3df, light, .24)
    terrain.strip(rows.slice(1), dark, 0xabbcdc, .42)
  } else terrain.strip(rows, dark, light, .65)
}

export function valleyHeight(x: number) {
  return 1.04 + .17 * cos(x * 1.15) - .12 * sin(x * 1.7) + .23 * cos(.59 * x + .94)
}
export function valley() {
  const terrain = new Terrain()
  slope(terrain, x => 1.51 + .18 * sin(.91 * x) - .24 * cos(1.16 * x), -6.4, 0x263656, 0x405987)
  slope(terrain, valleyHeight, 0, 0x34456a, 0x586f98)
  return terrain.geometry()
}

export function foreground() {
  const terrain = new Terrain()
  // A bright lip of moonlit snow over two crossing drifts.
  const bank = (x: number) => .42 + .26 * cos(x * .83 + 2.74) + .19 * sin(1.15 * x)
  const drift = (x: number) => .19 + .16 * cos(x * .85 + 1.1)
    + .52 * Math.exp(-((x + 8.2) ** 2) / 4) + .48 * Math.exp(-((x - 7.6) ** 2) / 6)
  slope(terrain, bank, -6.4, 0x394b72, 0x7f95bf)
  slope(terrain, drift, 0, 0x607296, 0xdce3f5, true)
  return terrain.geometry()
}
