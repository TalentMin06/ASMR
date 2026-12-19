import * as T from 'three'

const { sin, cos, PI } = Math
const V = T.Vector3
// A single moonward fill, evaluated when building the meshes. Indoor lights
// and shadows never affect the outdoor palette.
const moon = new V(-.58, .76, .31).normalize()

// Rows run from crest to foot. Sharing rows between snow and rock closes
// the lip without overlapping surfaces. Each depth layer ends up in one mesh.
class Terrain {
  private vertices: number[] = []
  private colors: number[] = []

  strip(rows: T.Vector3[][], dark: number, light: number, facet: number, wrap = false) {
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
      for (let i = 0; i < n - (wrap ? 0 : 1); i++) {
        const j = (i + 1) % n
        face(r, i, r + 1, i, r, j)
        face(r, j, r + 1, i, r + 1, j)
      }
    }
    const shade = new T.Color(dark)
    const snow = new T.Color(light)
    const tint = new T.Color()
    for (const row of normals) for (const normal of row) normal.normalize()
    const emit = (r: number, i: number, faceNormal: T.Vector3) => {
      const p = rows[r][i]
      const normal = normals[r][i]
      const fill = T.MathUtils.lerp(normal.dot(moon), faceNormal.dot(moon), facet)
      tint.copy(shade).lerp(snow, Math.max(0, fill))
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
  [-.74, 2.84, .46, -1.4, 2.6], [.18, 2.61, .3, 1.6, 2], [1.37, 2.13, .15, 2.2, 2.5], [3.7, 2.39, .19, 3.4, 2],
  [5.91, 2.89, .43, 5.6, 3.3], [6.8, 2.67, .32, 7.7, 2.4], [8.6, 2.3, .08, 8.4, 2.3], [10.4, 2.83, .25, 10, 3], [13, 2.32, .1, 13, 2],
]
const near: Knot[] = [
  [-13, 1.67, .06, -14, 1.8], [-10.2, 2.21, .18, -11.5, 2.5], [-9.5, 2.39, .24, -10.8, 2],
  [-8.14, 2.94, .44, -9.7, 3], [-7.5, 3.04, .66, -8.8, 2.2], [-6.6, 2.66, .32, -5, 2.9],
  [-5.26, 1.96, .04, -4.55, 2], [-4.18, 2.2, .16, -3.6, 2.6], [-3.66, 2.12, .06, -1.96, 1.9],
  [-2.12, 1.52, .018, -1.68, 1.4], [-1.4, 1.48, .012, -1.43, 1.6], [-.24, 1.95, .1, -1.09, 2.4],
  [.6, 2.2, .24, -.44, 1.7], [1.64, 2.84, .48, .32, 3], [2.3, 3.1, .78, 1.54, 2.1], [2.85, 3.00, .51, 4.18, 3.4],
  [3.62, 2.63, .39, 5.1, 2], [4.26, 2.48, .27, 5.95, 2.9], [5.82, 1.67, .02, 6.4, 1.5],
  [6.94, 2.19, .19, 6.78, 2.6], [7.74, 2.58, .49, 7.43, 2], [8.37, 2.43, .34, 9.98, 2.6],
  [10.08, 1.67, .03, 10.8, 1.7], [13, 2.27, .18, 13, 2.1],
]

export function mountains(distant: boolean) {
  const terrain = new Terrain()
  const knots = distant ? far : near
  const path = new T.CatmullRomCurve3(knots.map(([x, h, d]) => new V(x, h, d)))
  const steps = distant ? 4 : 8
  const crest = path.getPoints((knots.length - 1) * steps)
  const toe = crest.map((_, i) => {
    const j = Math.min(knots.length - 2, Math.floor(i / steps))
    const u = i / steps - j
    return new V(T.MathUtils.lerp(knots[j][3], knots[j + 1][3], u), -.2,
      T.MathUtils.lerp(knots[j][4], knots[j + 1][4], u))
  })
  const edge = crest.map(({ x, y, z }) => {
    const tongue = (.5 + .5 * sin(6.7 * x + sin(x * 3))) ** 3
    return Math.max(.003, z * (.56 + .60 * tongue + .09 * cos(14 * x))) / (y + .2)
  })
  const row = (drop: number, round: number) =>
    crest.map(({ x, y }, i) => {
      const p = new V(x, y, .14 * sin(x * 1.9))
      p.lerp(toe[i], edge[i] * drop)
      p.z += round * edge[i]
      return p
    })
  const lip = row(1, 0)
  const rock = distant ? [0x35496f, 0x5a7299] : [0x192442, 0x405682]
  const ice = distant ? [0x53648a, 0x7087ae] : [0x40527a, 0x99b2dc]
  terrain.strip([row(-.18, -1), row(0, 0), row(.42, .56), row(.9, .32), lip],
    ice[0], ice[1], .17)
  terrain.flank(lip, toe, steps, rock[0], rock[1])
  return terrain.geometry()
}

// A draped mantle and a recessed darker skirt share the same scalloped edge.
function cedar(terrain: Terrain, x: number, ground: number, z: number, height: number, seed: number) {
  const tiers = seed % 2 ? 4 : 3
  const width = height * (.326 + .046 * sin(seed))
  const trunk = [ground + height * .34, ground - .14].map(y =>
    Array.from({ length: 8 }, (_, i) => new V(x + .13 * width * sin(i * PI / 4), y, z + .13 * width * cos(i * PI / 4))))
  terrain.strip(trunk, 0x1e202e, 0x453944, .7, true)
  for (let k = 0; k < tiers; k++) {
    const level = k / (tiers - 1)
    const base = ground + height * (.126 + .464 * level)
    const radius = width * (1 - .49 * level)
    const length = height * (k === tiers - 1 ? .41 : .43 - .1 * level)
    const row = (r: number, h: number, droop: number) =>
      Array.from({ length: 18 }, (_, i) => {
        const a = i * PI / 9 + k * .38 + seed
        const lobe = .5 + .5 * cos(5 * a + k * 2 + seed)
        const spread = radius * r * (.94 + .092 * lobe + .07 * sin(a * 3 + seed))
        return new V(
          x + spread * sin(a) + .034 * height * level * sin(seed),
          base + length * h - droop * radius * (.269 * lobe + .092 * sin(3 * a + k) + .097 * cos(a)),
          z + spread * cos(a),
        )
      })
    const edge = row(.91, .27, .84)
    terrain.strip([row(.001, 1, 0), row(.25, .972, .02), row(.44, .84, .08), row(.59, .61, .23),
      row(.91, .41, .58), row(1, .307, .86), edge], 0x253458, 0x869dcc, .15, true)
    terrain.strip([edge, row(1.025, .14, .84), row(.97, .08, .92), row(.22, .05, .1)],
      0x0f1930, 0x223853, .27, true)
  }
}

function slope(terrain: Terrain, profile: (x: number) => number, z: number, dark: number, light: number) {
  const rows = [0, .11, .33, .69, 1].map(t => Array.from({ length: 53 }, (_, i) => {
    const x = (i - 26) / 2 + t * .24 * sin(i)
    return new V(x, profile(x) - t * t * 1.7, z + t * (1.36 + .24 * cos(x * 2)))
  }))
  terrain.strip(rows, dark, light, .5)
}

export function valleyHeight(x: number) {
  return 1.14 + .18 * cos(x * 1.15) - .13 * sin(x * 1.7) + .17 * cos(.59 * x + .94)
}
export function valley() {
  const terrain = new Terrain()
  slope(terrain, x => 1.51 + .18 * sin(.91 * x) - .24 * cos(1.16 * x), -6.4, 0x202d4e, 0x3a517e)
  slope(terrain, valleyHeight, 0, 0x223052, 0x445980)
  return terrain.geometry()
}

export function foreground() {
  const terrain = new Terrain()
  const bank = (x: number) => .61 + .23 * cos(x * .79 + 2.94) + .16 * sin(1.21 * x - .83)
  const drift = (x: number) => .27 + .17 * sin(x * .94 + 2.2) - .11 * cos(1.12 * x) + .16 * (x / 6) ** 2
  slope(terrain, bank, -6.4, 0x263355, 0x495e86)
  slope(terrain, drift, 0, 0x253458, 0x6f8ab9)
  for (const [x, h, seed] of [[-7.92, 2.24, 1], [-6.47, 1.33, 2],
    [5.92, 1.08, 4], [7.11, 1.59, 6], [8.22, 2.48, 5]]) {
    cedar(terrain, x, drift(x) - .11, .25 * (1.36 + .24 * cos(x * 2)), h, seed)
  }
  return terrain.geometry()
}
