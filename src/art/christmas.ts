import * as T from 'three'
import { giftBox } from '../../shared/world'
import { batch, box, cyl, glow, group, line, mesh, oval, pi, ring, stain } from './model'

// Construction switches, applied before the room's static geometry is merged.
const holiday = { snow: true, lights: true, baubles: true, gifts: true }

// Centre, spread, depth, rise, tilt and the height of the branch fork.
const boughs = [
  [-.55, 1.31, .15, .61, .34, .25, .09, .98],
  [.38, 1.91, .12, .65, .39, .31, -.08, 1.43],
  [-.54, 2.28, .04, .61, .35, .29, .15, 1.86],
  [.37, 2.40, -.23, .35, .22, .18, -.08, 2.04],
  [-.39, 2.70, -.11, .34, .23, .18, .10, 2.36],
  [.27, 3.02, .06, .41, .26, .25, -.18, 2.65],
  [-.09, 3.31, .04, .42, .27, .25, .04, 2.93],
]

// Shape concentric rings over a drooping branch. A rolled snow lip follows
// the same lobes as the foliage, leaving the finer needle tips exposed.
function pad(tree: T.Group, index: number, snow: boolean) {
  const [x,y,z,w,d,h,tilt] = boughs[index]
  const n = snow ? 56 : 104
  const geo = new T.CylinderGeometry(.01, 1, 1, n, 6, true)
  const p = geo.attributes.position
  const radii = snow ? [.001,.35,.64,.81,.87,.84,.65] : [.001,.36,.68,.91,1,.84,.001]
  const heights = snow ? [1.42,1.35,1.14,.95,.71,.56,.40] : [1,.97,.79,.42,-.04,-.15,.06]
  for (let i = 0; i < p.count; i++) {
    const row = Math.floor(i/(n+1)), a = (i%(n+1))*2*pi/n
    const phase = index * 2.39
    const tuft = Math.abs(Math.cos(5*a + .55*Math.sin(3*a) + phase))
    const tip = snow ? 0 : .5+.5*Math.cos(44*a+phase)
    const edge = radii[row]
    const r = edge*(1+edge*(.095*Math.sin(3*a+phase)+.09*(tuft-.6)-.07*tip))
    const u = r*Math.sin(a)
    const drop = edge*edge*(.34*tuft + .35*tip + .12*Math.sin(7*a+phase))
    p.setXYZ(i,w*u,h*(heights[row]-drop)+tilt*u,d*r*Math.cos(a))
  }
  geo.computeVertexNormals()
  mesh(tree,geo,snow ? 0xfff8e9 : 0x587342,x,y,z)
}

function pot(tree: T.Group) {
  cyl(tree, 0x874e2b, 0,.47,0,.53,.94,.42,20)
  ring(tree, 0xa6683c, 0,.94,0,.51,.052,24)
  ring(tree, 0x61351f, 0,.39,0,.49,.022,24)
  cyl(tree, 0x422720, 0,.95,0,.48,.02)
}

function pine(tree: T.Group) {
  const wood = 0x744329
  const trunk = new T.CatmullRomCurve3([
    new T.Vector3(-.04,.46,0), new T.Vector3(.14,1.10,0),
    new T.Vector3(-.12,1.73,0), new T.Vector3(.085,2.28,0),
    new T.Vector3(-.12,2.81,0), new T.Vector3(-.09,3.4,0),
  ])
  const stem = new T.TubeGeometry(trunk,32,1,10,false)
  const p = stem.attributes.position
  for (let i=0;i<=32;i++) {
    const centre = trunk.getPointAt(i/32)
    for (let j=0;j<=10;j++) {
      const k = i*11+j
      const v = new T.Vector3().fromBufferAttribute(p,k)
      v.lerp(centre,.83+.126*i/32)
      p.setXYZ(k,v.x,v.y,v.z)
    }
  }
  stem.computeVertexNormals()
  mesh(tree,stem,wood)
  boughs.forEach(([x,y,z,w,,,,fork],i) => {
    const base = trunk.getPointAt((fork-.46)/2.94)
    line(tree,wood,[base.toArray(),[x*.75,fork+.08,z*.45],[x,y+.08,z]],.038+w*.045)
    pad(tree,i,false)
    if (holiday.snow) pad(tree,i,true)
  })
}

function decorate(tree: T.Group, lights: T.Group) {
  if (holiday.baubles) {
    for (const [x,y,z] of [[-.76,1.86,.30],[.65,1.49,.29],[.38,2.66,.28]]) {
      line(tree,0xb07b35,[[x,y+.08,z],[x,y+.41,z-.08]],.008,3)
      cyl(tree,0xe2aa53,x,y+.093,z,.032,.046)
      oval(tree,0xb82019,x,y,z,.092)
      oval(tree,0xffb578,x-.025,y+.062,z+.061,.014)
    }
  }
  if (!holiday.lights) return
  const bulb = new T.MeshBasicMaterial({ color: 0xffdf80 })
  const cord = [
    [-.77,1.28,.50],[-.37,1.34,.55],[-.07,1.50,.42],[.24,1.91,.53],
    [.53,1.99,.54],[.03,2.08,.27],[-.27,2.30,.43],[-.56,2.34,.42],
    [-.42,2.61,.02],[-.04,2.96,.29],[.16,3.09,.35],
  ]
  line(tree,0x936532,cord,.005,44)
  for (const i of [1,2,3,4,6,7,9,10]) {
    const [x,y,z] = cord[i]
    oval(tree,bulb,x,y,z,.034)
    glow(lights,x,y+.03,z+.045,.42,.42,.50,0xffad32)
  }
}

function presents(tree: T.Group, targets: T.Object3D[]) {
  const gold = 0xffca67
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

export function christmas(fixed: T.Object3D, root: T.Object3D, targets: T.Object3D[]) {
  const tree = group(fixed, giftBox.x - .37, 0, giftBox.z - .76)
  stain(tree, 0, .016, 0, 2.6, 1.9, .56)
  const plant = group(tree, 0, 0, .20)
  pot(plant)
  const crown = group(plant, 0, .14, 0)
  pine(crown)
  const lights = group(root, tree.position.x, crown.position.y, tree.position.z + plant.position.z)
  lights.visible = false
  decorate(crown, lights)
  if (holiday.gifts) presents(tree, targets)
  return () => { lights.visible = fixed.visible }
}
