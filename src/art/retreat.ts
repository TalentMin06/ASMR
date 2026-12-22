import * as T from 'three'
import { night } from './night'
import { pools, shelf } from '../../shared/world'
import {
  batch,
  box,
  canvasMap,
  cos,
  cyl,
  glow,
  granite,
  group,
  line,
  mat,
  mesh,
  oval,
  pi,
  rand,
  ring,
  sin,
  stain,
  tau,
  timber,
  wood,
} from './model'
import { accessory, flower, itemPosition, rackItems, towel } from './accessories'
import { christmas } from './christmas'
import { barrel, pool, rock, steam } from './water'

const ebony = timber(0x512e23),
  cedar = timber(0x975630),
  gold = 0xe6a04e
const paper = new T.MeshBasicMaterial({
  map: canvasMap(256, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256)
    const stops = [0, .29, .46, .61, .77, 1]
    night.lantern.paper.forEach((color, i) => g.addColorStop(stops[i], color))
    c.fillStyle = g
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 28; i++) {
      c.fillStyle = '#933d3063'
      c.fillRect(0, (i * 256) / 28, 256, 1.57)
    }
  }),
})
function lantern(p: T.Object3D, x: number, y: number, z: number, k: number, hanging = false) {
  const g = group(p, x, y, z)
  g.scale.setScalar(k)
  const h = hanging ? 1.025 : 0.86
  oval(g, paper, 0, 0, 0, 0.772, h, 0.772, 0.87, 40)
  for (const s of [-1, 1]) {
    cyl(g, ebony, 0, s * h, 0, 0.338, 0.16)
    cyl(g, gold, 0, s * h * 0.947, 0, 0.344, 0.034)
  }
  for (let i = 0; i < 7; i++) {
    const stripe = group(g)
    stripe.rotation.y = (i * tau) / 7
    line(
      stripe,
      0xb95d23,
      [
        [0, -h, 0.241],
        [0, -h * 0.69, 0.61],
        [0, 0, 0.774],
        [0, h * 0.69, 0.61],
        [0, h, 0.241],
      ],
      0.009,
    )
  }
  if (hanging) {
    cyl(g, ebony, 0, h + 2, 0, 0.029, 4)
    cyl(g, 0xcc5625, 0, -h - 0.245, 0, 0.024, 0.41)
    oval(g, gold, 0, -h - 0.228, 0, 0.087)
    cyl(g, 0xca5125, 0, -h - 0.55, 0, 0.049, 0.412, 0.124)
    cyl(g, gold, 0, -h - 0.392, 0, 0.079, 0.036)
  } else {
    cyl(g, ebony, 0, -h - 0.094, 0, 0.612, 0.189)
    stain(p, x, 0.014, z, 4.1, 3.82, night.lantern.floorGlow, 0xff9350, true)
  }
  glow(g, 0, 0, 0.779, 4.93, 5.36, 0.58)
  glow(g, 0, 0, 0.81, 2.41, 2.94, 0.46, 0xffbd4d)
}

function pathCandles(p: T.Object3D) {
  // One small turned profile shared by all four candles. The colour runs
  // from the amber wax through the melted rim and wick to a tapered flame.
  const profile = [
    [.105, .067, 0xc96532], [.107, .109, 0xf69b45], [.107, .24, 0xffd589],
    [.1, .257, 0xffedb9], [.08, .257, 0xfff3cf], [.011, .245, 0xffc15b],
    [.011, .247, 0x632f27], [.011, .311, 0x52241d], [.026, .316, 0xffaf39],
    [.045, .36, 0xfff8bb], [.036, .425, 0xfffde3], [0, .523, 0xffd36c],
  ]
  const wax = new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 16)
  const colors = profile.map(([, , color]) => new T.Color(color))
  const rgb = new Float32Array(wax.attributes.position.count * 3)
  for (let i = 0; i < wax.attributes.position.count; i++)
    colors[i % colors.length].toArray(rgb, i * 3)
  wax.setAttribute('color', new T.BufferAttribute(rgb, 3))
  const lit = new T.MeshBasicMaterial({ vertexColors: true })
  const { color, spill, halo } = night.candle
  // Nest the saucers just off the walkable stones on alternating sides.
  for (const [x, z, scale] of [[-4.62, .04, .98], [4.56, .28, .91], [-4.75, 3.41, .9], [5.09, 3.08, 1.04]]) {
    const g = group(p, x, 0, z)
    g.scale.setScalar(scale)
    cyl(g, 0x663638, 0, .035, 0, .163, .07, .12, 16)
    cyl(g, gold, 0, .075, 0, .164, .018, .163, 16)
    mesh(g, wax, lit)
    stain(g, 0, .007, 0, 2.36, 2.25, spill, color, true)
    stain(g, 0, .015, 0, .72, .64, .85)
    glow(g, 0, .41, .054, 1.08, 1.09, halo, color)
    glow(g, 0, .41, .06, .42, .51, .8, 0xffbd57)
  }
}

function greenery(p: T.Object3D, x: number, z: number, k: number) {
  const g = group(p, x, 0, z)
  g.scale.setScalar(k)
  for (let j = 0; j < 7; j++) {
    const stem = group(g)
    stem.rotation.y = j * 2.39
    const h = 1.86 + rand() * 2.06
    const r = rand() * 0.88 + 0.43
    const curve = (t: number) => [r * t ** 1.6, h * t, 0]
    line(stem, 0x676747, [curve(0), curve(0.42), curve(0.81), curve(1)], 0.036)
    for (let i = 0; i < 10; i++) {
      const t = 0.41 + i * 0.066
      const leaf = group(stem, ...(curve(t) as [number, number, number]))
      leaf.rotation.y = i * 2.39
      leaf.rotation.z = rand() * 0.74 - 0.35
      const l = 0.42 + rand() * 0.36
      const geo = new T.PlaneGeometry(1, 1, 6, 2)
      const a = geo.attributes.position
      for (let n = 0; n < a.count; n++) {
        const u = a.getX(n) + 0.5,
          f = a.getY(n)
        a.setXYZ(
          n,
          u * l,
          sin(u * pi) * 0.131 - u * u * 0.23 - 0.074 * Math.abs(f),
          -f * sin(u * pi) * 0.32,
        )
      }
      geo.computeVertexNormals()
      mesh(leaf, geo, night.foliage[i % night.foliage.length])
    }
  }
}

function tea(p: T.Object3D, x: number, z: number, updates: ((t: number) => void)[]) {
  const g = group(p, x, 0.283, z)
  const china = mat(0xfff1d1, undefined, 0.26)
  oval(g, timber(0x95532b), 0, 0.08, 0, 1.08, 0.121, 0.63, 0.72)
  const pot = group(g, 0.29, 0.188, -0.06)
  oval(pot, china, 0, 0.258, 0, 0.322, 0.287, 0.307)
  cyl(pot, 0x3b646d, 0, 0.51, 0, 0.217, 0.053)
  oval(pot, china, 0, 0.521, 0, 0.226, 0.071, 0.226)
  oval(pot, 0x39515a, 0, 0.601, 0, 0.068)
  line(
    pot,
    china,
    [
      [-0.24, 0.176, 0],
      [-0.383, 0.29, 0],
      [-0.503, 0.464, 0],
    ],
    0.073,
  )
  ring(pot, 0x494041, 0.291, 0.27, 0, 0.183, 0.039).rotation.x = 0
  for (const x of [-0.612, -0.272]) {
    const z = x > -0.4 ? 0.246 : -0.009
    cyl(g, china, x, 0.305, z, 0.149, 0.219, 0.11)
    cyl(g, 0xaa7626, x, 0.418, z, 0.123, 0.006)
    ring(g, 0x3f6574, x, 0.37, z, 0.144, 0.009)
  }
  steam(g, -0.26, 0.419, 0.243, 0.53, 6, updates)
}
function baskets(p: T.Object3D, targets: T.Object3D[]) {
  for (const filled of [false, true]) {
    const x = filled ? 8.96 : 10.53
    const z = filled ? 1.21 : .99
    const g = group(p, x, .34, z)
    box(g, cedar, 0, -.17, 0, 1.05, .34, .94, .045)
    box(g, timber(0xbd7741), 0, -.05, 0, 1.11, .1, 1, .025)
    stain(g, 0, .006, 0, 1.15, 1, .9)
    cyl(g, timber(0x90512c), 0, .052, 0, .4, .09)
    for (let i = 0; i < 20; i++) {
      const a = i * tau / 20
      const stave = group(g, .435 * sin(a), .24, .435 * cos(a))
      stave.rotation.y = a
      box(stave, timber(i % 2 ? 0xc88446 : 0xb7763c), 0, 0, 0, .145, .426, .046).rotation.x = .15
    }
    for (const y of [.09, .21, .335, .45])
      ring(g, timber(y === .45 ? 0xe2a863 : 0x93542c), 0, y, 0, .423 + y * .15, y === .45 ? .04 : .018, 24)
    if (!filled) continue
    for (const [x, z, h, color] of [[-.186, -.09, .71, 0x75b6aa], [.16, -.12, .59, 0xe8a06c], [.04, .18, .47, 0xffdeb0]]) {
      const b = group(g, x, .1, z)
      box(b, color, 0, h / 2, 0, .278, h, .245, .065, 2)
      box(b, 0xfff4d9, 0, h * .68, .125, .172, .153, .012, .005)
      cyl(b, cedar, 0, h + .038, 0, .084, .076)
      if (z < 0) {
        cyl(b, 0xfff1d2, 0, h + .12, 0, .036, .105)
        box(b, 0xfff1d2, Math.sign(x) * .054, h + .19, 0, .235, .063, .09, .022)
      }
    }
    const hit = box(g, new T.MeshBasicMaterial({ visible: false }), 0, .44, 0, .95, .91, .67)
    hit.userData.hat = 10
    targets.push(hit)
  }
}

function rack(p: T.Object3D, targets: T.Object3D[]) {
  const g = group(p, shelf.x, 0, shelf.z)
  box(g, ebony, 0, 1.411, -0.37, 2.89, 2.766, 0.13)
  box(g, cedar, 0, 0.22, 0.03, 2.83, 0.44, 1.12, 0.081)
  for (const s of [-1, 1]) {
    box(g, cedar, s * 1.381, 1.412, 0, 0.143, 2.824, 1.04, 0.047)
    box(g, timber(0xc07e43), s * 0.696, 0.286, 0.585, 1.32, 0.364, 0.073)
    oval(g, 0x87542a, s * 0.686, 0.297, 0.658, 0.07)
  }
  for (const [row, ids] of rackItems.entries()) {
    const y = itemPosition(row, 0).y
    box(g, cedar, 0, y - 0.068, 0.027, 2.9, 0.136, 1.16, 0.052)
    box(g, new T.MeshBasicMaterial({ color: 0xffce7d }), 0, y - 0.117, 0.611, 2.66, 0.035, 0.056)
    for (const col of ids.keys()) {
      const { id, x, z } = itemPosition(row, col)
      const hat = accessory(id)
      g.add(hat)
      hat.position.set(x, y + (id === 7 ? 0.195 : 0.01), z)
      hat.scale.setScalar(id === 7 ? 0.52 : id === 2 ? 1 : id === 0 ? 0.84 : 1.16)
      stain(g, x, y + 0.008, z, 0.986, 0.694, 0.89)
      const hit = box(
        g,
        new T.MeshBasicMaterial({ visible: false }),
        x,
        y + 0.251,
        z,
        0.899,
        0.75,
        0.133,
        0,
      )
      hit.userData.hat = id
      targets.push(hit)
    }
  }
  lantern(g, -0.995, 3.253, -0.373, 0.432)
}
// Apply this after batch(): boards, buckets and joinery share one material.
// The merged positions are in room space. Only the horizontal deck at y=-.001
// gets the broken light streaks, computed once per static cache bake.
function finishTimber(material: T.MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    const { sky, amber, skyStrength, amberStrength } = night.floor
    shader.uniforms.skySheen = { value: new T.Color(sky).multiplyScalar(skyStrength) }
    shader.uniforms.warmSheen = { value: new T.Color(amber).multiplyScalar(amberStrength) }
    shader.vertexShader = 'varying vec3 board;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nboard = position;',
    )
    shader.fragmentShader = `
      varying vec3 board;
      uniform vec3 skySheen,warmSheen;
      float fiberHash(vec2 p) {
        vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float fibers(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(fiberHash(i),fiberHash(i+vec2(1,0)),f.x),
                   mix(fiberHash(i+vec2(0,1)),fiberHash(i+vec2(1)),f.x),f.y);
      }
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      if(abs(board.y+.001)<.007) {
        vec2 p=board.xz;
        float pools=fibers(p*vec2(1.34,1.72));
        float streaks=fibers(p*vec2(1.86,22.)+pools*.69);
        float flecks=fibers(p*vec2(5.3,37.)+streaks*.6);
        float shine=smoothstep(.54,.85,.59*streaks+.23*flecks+.18*pools);
        // A narrow, uneven reflection extends from each row of lanterns.
        float x=abs(p.x)+.34*(pools-.5);
        vec2 rear=(vec2(x,p.y)-vec2(4.37,-4.84))*vec2(1.28,.24);
        vec2 front=(vec2(x,p.y)-vec2(9.88,3.54))*vec2(1.36,.39);
        float warm=exp(-dot(rear,rear))+exp(-dot(front,front));
        float cool=(1.-warm)*(.07+.93*smoothstep(.26,.79,fibers(p*vec2(.75,.28))));
        outgoingLight*=.83+.24*pools;
        outgoingLight+=cool*skySheen*(.095+shine)+warm*warmSheen*(.11+shine*1.58);
      }
      #include <opaque_fragment>
    `)
  }
}

// In the fixed view, a broad key on one shoulder and a cooler grazing
// reflection separate the rounded stones without tracing their silhouettes.
function finishStone(material: T.MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    const { light, edge, bounce } = night.stone
    shader.uniforms.lanternBounce = { value: new T.Color(light).multiplyScalar(bounce) }
    shader.uniforms.skyBounce = { value: new T.Color(edge).multiplyScalar(bounce) }
    // Merged stones are in room space. Bake the pool light on raised rims
    // only, so the low stepping stones keep their original cool shadows.
    for (const id of ['spring', 'mist'] as const) {
      const { x, z, rx, rz } = pools.find(pool => pool.id === id)!
      shader.uniforms[id + 'Rim'] = { value: new T.Vector4(x, z, 1 / rx, 1 / rz) }
      shader.uniforms[id + 'Light'] = { value: new T.Color(night.fill.color).multiplyScalar(night.fill[id]) }
    }
    shader.vertexShader = `
      uniform vec4 springRim,mistRim;
      uniform vec3 springLight,mistLight;
      varying vec3 rimFill;
      float bank(vec2 p){ return 1.-smoothstep(1.,1.65,dot(p,p)); }
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec2 s=(position.xz-springRim.xy)*springRim.zw;
      vec2 m=(position.xz-mistRim.xy)*mistRim.zw;
      rimFill=smoothstep(.08,.28,position.y)*(
        springLight*bank(s)*(.56+.6*abs(s.x)-.4*s.y)+
        mistLight*bank(m)*(.75+.47*m.x+.19*m.y));
    `)
    shader.fragmentShader = 'varying vec3 rimFill;\nuniform vec3 lanternBounce,skyBounce;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float shoulder=dot(normal,vec3(-.61,.71,.35));
       float facing=smoothstep(-.24,.88,shoulder);
       float lip=1.-smoothstep(.12,.71,normal.z);
       float moss=step(diffuseColor.r,diffuseColor.g*.81);
       outgoingLight*=.75+.37*facing;
       outgoingLight+=(1.-.67*moss)*(lanternBounce*facing*facing+
         skyBounce*lip*smoothstep(-.55,.65,normal.y+.35*normal.x));
       // Broad bounce on the bank, with a softer gold sheen on the wet upper edge.
       float up=normal.y+.56*normal.z;
       float sheen=smoothstep(.89,1.14,up);
       outgoingLight+=rimFill*(1.-.75*moss)*(.66*smoothstep(-.16,.89,up)+
         vec3(1.1,1.34,.95)*sheen*sheen);
       #include <opaque_fragment>`,
    )
  }
}

function windowAndFloor(p: T.Object3D) {
  const deck = group(p)
  // Broad reflection on the foreground cedar, below the stones and furniture.
  stain(deck, 0, .006, 4.65, 16, 9.7, .084, 0xc48070, true)
  const grain = night.floor.boards
  box(deck, ebony, 0, -0.212, 0, 23, 0.27, 15)
  for (let i = 0; i < 21; i++) {
    let x = -12 - rand() * 6
    while (x < 11.5) {
      const w = 5 + rand() * 6
      box(
        deck,
        timber(grain[Math.floor(rand() * grain.length)]),
        x + w / 2,
        -0.078,
        -5.61 + i * 0.643,
        w - 0.009,
        0.154,
        0.641,
        0.017,
      )
      x += w
    }
  }
  for (let i = 0; i < 44; i++)
    box(p, timber(grain[i % 4]), i * 0.516 - 11.12, 0.353, -5.8, 0.514, 0.71, 0.37, 0.01)
  box(p, ebony, 0, 0.75, -5.69, 22.7, 0.211, 0.654, 0.04)
  box(p, timber(0xa36c52), 0, 0.84, -5.693, 22.75, 0.065, 0.664, 0.018)
  box(p, new T.MeshBasicMaterial({ color: 0xffc46f }), 0, 0.606, -5.479, 22, 0.036, 0.067)
  for (const s of [-1, 1]) {
    box(p, ebony, s * 10.96, 3.9, -5.76, 0.56, 8.2, 0.67)
    box(p, ebony, s * 11.191, 3.561, -0.53, 0.28, 7.31, 10.4)
    for (const x of [4.92, 8.86]) {
      box(p, timber(0x3b2523), s * x, 4.39, -5.88, 0.124, 7.39, 0.164, 0.014)
      box(p, timber(0x965627), s * x + 0.038, 4.39, -5.785, 0.022, 7.39, 0.012, 0)
    }
    lantern(p, s * 9.59, 4.42, -4.91, 1.022, true)
    greenery(p, s * 9.95, -3.47, 1.17)
    for (let i = 0; i < 7; i++) {
      const x = s * (9.34 + rand() * 1.83),
        z = -4.99 + rand() * 2.41
      rock(p, x, 0.23, z, rand() * 0.51 + 0.47, 0.36 + rand() * 0.5, 0.61, 0x605d72)
    }
    for (let i = 0; i < 4; i++)
      stain(deck, s * (1.52 + i * 2.76), 0.01, -5.37, 4.27, 3.9, 0.155, 0xff8e5d, true)
    lantern(p, s * 4.36, 0.648, -4.836, 0.673)
    lantern(p, s * 10.18, 0.791, 3.69, 0.82)
    for (let i = 0; i < 11; i++) {
      const x = s * (9.47 + rand() * 2.42),
        z = 4.322 + rand() * 2.716
      rock(p, x, 0.124, z, 0.8, 0.416 + rand() * 0.41, 0.65, i % 2 ? 0x6e6d83 : 0x958799)
      if (i % 3 === 0) {
        greenery(p, x, z, 0.412)
        flower(p, x, 0.881, z + 0.673, 0.963)
      }
    }
  }
}
export function retreat(root: T.Object3D) {
  const targets: T.Object3D[] = [],
    updates: ((t: number) => void)[] = []
  const fixed = group(root)
  windowAndFloor(fixed)
  const baths = pools.map((b) => pool(fixed, root, b))
  const path = [
    [-10, 1.8],
    [-9.53, 0.67],
    [-8.25, -0.15],
    [-6.65, -0.5],
    [-5.26, -0.54],
    [-4.574, 0.92],
    [-4.18, 2.25],
    [-3.51, 3.52],
    [-2.26, 4.27],
    [-0.88, 4.59],
    [0.61, 4.38],
    [2, 3.88],
    [3.34, 3.22],
    [4.28, 2.318],
    [4.98, 1.21],
    [5.64, 0.16],
    [7.12, -0.408],
    [8.37, 0.949],
    [9.261, 1.9],
  ]
  for (const [x, z] of path) {
    const m = rock(
      fixed,
      x,
      -0.05,
      z,
      0.79 + rand() * 0.15,
      0.114,
      0.51 + rand() * 0.146,
      rand() < 0.5 ? 0x88859b : 0xa196a5,
    )
    m.rotation.set(0, rand() * 1.33 - 0.6, 0)
    stain(fixed, x, 0.009, z, 2.536, 1.68, 0.68)
  }
  for (const s of [-1, 1]) {
    for (const [x, z] of [
      [4.6, -2.3],
      [9.56, 3.2],
      [10.1, -2.23],
      [4.83, 4.59],
    ]) {
      stain(fixed, s * x, 0.012, z, 2.36, 7, 0.115, 0xff945c, true)
    }
  }
  for (const [x, z, k] of [
    [-9.37, -1.921, 0.51],
    [-8.74, -1.88, 0.387],
    [9.45, 2.17, 0.494],
  ]) {
    const g = group(fixed, x, 0, z)
    barrel(g, k, k, k * 1.19)
    cyl(g, ebony, 0, k * 1.14, 0, k * 0.85, 0.03)
    towel(g, 0, k * 1.15, 0)
  }
  rock(fixed, 8.389, 0.018, 5.84, 1.773, 0.286, 1.249, 0x827467).rotation.set(0, 0, 0)
  tea(fixed, 8.38, 5.72, updates)
  rack(fixed, targets)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = (9.97 + rand() * 1.1) * s,
        z = 4.43 + rand() * 1.75
      greenery(fixed, x, z, 0.49)
      flower(fixed, x + 0.138, 1.23, z + 0.14, 0.69 + rand() * 0.34)
    }
    greenery(fixed, s * 10.97, 2.6, 0.492)
    // Preserve the seeded layout of the remaining props after removing three
    // ten-sample plant patches on each side of the shared pool.
    for (let i = 0; i < 30; i++) rand()
  }
  baskets(fixed, targets)
  pathCandles(fixed)
  batch(fixed)
  for (const part of fixed.children) {
    if (!(part instanceof T.Mesh)) continue
    if (part.material.map === wood) finishTimber(part.material)
    if (part.material.map === granite) finishStone(part.material)
  }
  // Keep the holiday display separate from the opening screen's baked scenery.
  const holiday = group(fixed)
  updates.push(christmas(holiday, root, targets))
  batch(holiday)
  holiday.visible = false
  return { updates, targets, baths, fixed, holiday }
}
