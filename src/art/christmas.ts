import * as T from 'three'
import { night } from './night'
import { giftBox } from '../../shared/world'
import { batch, box, cyl, group, line, mesh, oval, ring, rounded, stain, tau, timber } from './model'

// Construction switches, applied before the room's static geometry is merged.
const holiday = { snow: true, lights: true, baubles: true, gifts: true }

// Local centre, spread, depth, rise, tilt and branch attachment along the trunk.
// The two small rear fans peek out between the projecting left and right limbs.
const boughs = [
  [-.56, 1.25, .10, .60, .23, .25, .045, .14],
  [ .38, 1.83, .10, .63, .24, .29, -.05, .27],
  [-.54, 2.17, .00, .60, .24, .31, .15, .435],
  [ .40, 2.26,-.21, .29, .16, .17,-.065, .51],
  [-.39, 2.57,-.11, .29, .16, .15, .095, .61],
  [ .29, 2.94, .00, .38, .19, .21,-.165, .73],
  [-.09, 3.26, .02, .41, .20, .25, .065, .85],
]

// Both surfaces follow the same undulating perimeter. The snow rolls back
// under itself, with the deepest overhangs away from the ends of the bough.
function pad(tree: T.Group, index: number, snow: T.MeshStandardMaterial | null) {
  const [x,y,z,w,d,h,tilt] = boughs[index]
  const phase = index * 2.39
  const radii = snow ? [.001,.28,.54,.73,.83,.88,.89,.86,.72] : [.001,.36,.70,.91,.98,.89,.001]
  const heights = snow ? [1.44,1.42,1.31,1.19,1.02,.91,.80,.72,.54] : [1,.97,.76,.49,.12,-.02,.14]
  const n = snow ? 96 : 48
  const geo = new T.CylinderGeometry(1, 1, 1, n, radii.length-1, true)
  const p = geo.attributes.position
  const colors = snow && new T.BufferAttribute(new Float32Array(p.count*3),3)
  for (let i = 0; i < p.count; i++) {
    const row = Math.floor(i/(n+1)), a = (i%(n+1))*tau/n
    const edge = radii[row]
    const swell = Math.sin(a*3+phase) + .45*Math.cos(a*5-phase)
    const curl = .5 + .5*Math.cos(12*a + phase + 1.05*Math.sin(4*a+phase))
    const lobes = curl*(.78+.28*Math.sin(3*a+phase)) + .13*Math.sin(17*a+phase)
    const r = edge*(1+edge*(.044*swell+.068*lobes))
    const u = r*Math.sin(a)
    const lip = snow ? (row/(radii.length-1))**1.7 : edge**3
    const drop = lip*((snow ? .49 : .23)*lobes + .13*swell + .11*Math.sin(7*a+phase))
    p.setXYZ(i,w*u,h*(heights[row]-drop)+tilt*u,d*r*Math.cos(a))
    if (colors) {
      // Cool reflected light beneath the ivory ridge.
      const tone = Math.max(.28, 1.62 - lip - .43*u - .14*swell*edge - drop*.46 + .32*r*Math.cos(a))
      colors.setXYZ(i,tone*.96,tone*.94,tone*(.9+.17*lip))
    }
  }
  if (colors) geo.setAttribute('color',colors)
  geo.computeVertexNormals()
  mesh(tree,geo,snow ?? 0x3a644f,x,y,z)
}

// Short, drooping sprays break up the underside of the clipped branch pads.
// Bake them into one mesh; a local seed leaves all other room details unchanged.
function needles(tree: T.Group) {
  let seed = 1957
  const random = () => (seed = seed*16807%2147483647)/2147483647
  const points: number[] = [], colors: number[] = []
  const tint = new T.Color()
  for (const [x,y,z,w,d,h,tilt] of boughs) {
    const count = Math.ceil(w*185)
    for (let i=0;i<count;i++) {
      const angle = (i+.8*random())*tau/count
      const sx = Math.sin(angle), sz = Math.cos(angle)
      const reach = .72+.19*random()
      const px = x + w*reach*sx, py = y + h*(.31+.23*random()) + tilt*reach*sx
      const pz = z + d*reach*sz
      const length = h*(.48+.3*random())
      const shade = .52+.97*random()
      for (let j=-3;j<=3;j++) {
        const offset = j*.023
        const tx = px + .102*sx + offset*sz
        const ty = py - length*(1-.04*j*j) + .042*random()
        const tz = pz + .092*sz - offset*sx
        const dx = .017*sz, dz = -.017*sx
        points.push(px-dx,py,pz-dz, tx,ty,tz, px+dx,py,pz+dz)
        tint.setHex(j%2 ? 0x518168 : 0x365b4e).multiplyScalar(shade)
        colors.push(tint.r,tint.g,tint.b, tint.r*.62,tint.g*.62,tint.b*.62, tint.r,tint.g,tint.b)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  mesh(tree, geo, new T.MeshStandardMaterial({
    vertexColors: true, side: T.DoubleSide, roughness: 1, emissive: 0x0d201c,
  }))
}

function pot(tree: T.Group) {
  cyl(tree, timber(0xa8683d), 0,.36,0,.53,.72,.44,26)
  ring(tree, timber(0xbb7948), 0,.72,0,.515,.05,26)
  ring(tree, 0x5e3927, 0,.59,0,.517,.019,26)
  ring(tree, 0x5e3927, 0,.24,0,.474,.018,26)
  for (let i=0;i<26;i++) {
    const x = Math.sin(i*tau/26), z = Math.cos(i*tau/26)
    line(tree,0x693b24,[[x*.442,.02,z*.442],[x*.53,.715,z*.53]],.007,1)
  }
  cyl(tree, timber(0x583422), 0,.685,0,.487,.025)
  const stones = [
    [.26,-.14,.122], [.32,.045,.095], [-.25,.08,.105], [-.19,.23,.063],
    [.2,.18,.048], [.347,.185,.036], [-.33,-.09,.057],
  ]
  for (const [x,z,r] of stones)
    oval(tree,0x9d7e61,x,.738,z,r,.75*r,.82*r,1,7)
}

function pine(tree: T.Group) {
  const wood = timber(0xa2724e)
  const trunk = new T.CatmullRomCurve3([
    new T.Vector3(-.025,.58,.175), new T.Vector3(-.015,.79,.14),
    new T.Vector3(.185,1.19,-.025), new T.Vector3(-.12,1.80,-.05),
    new T.Vector3(.05,2.28,0), new T.Vector3(-.12,2.81,0),
    new T.Vector3(-.09,3.4,0),
  ])
  const stem = new T.TubeGeometry(trunk,36,1,20,false)
  const p = stem.attributes.position
  const bark = new T.BufferAttribute(new Float32Array(p.count*3),3)
  const v = new T.Vector3()
  for (let i=0;i<=36;i++) {
    const t = i/36, centre = trunk.getPointAt(t)
    for (let j=0;j<=20;j++) {
      const k = i*21+j
      const grain = 1+.07*Math.sin(j*7*tau/20+9*t)+.035*Math.cos(j*3*tau/20)
      const radius = (.125-.09*t+.093*Math.exp(-t*15))*grain
      v.fromBufferAttribute(p,k).lerp(centre,1-radius)
      p.setXYZ(k,v.x,v.y,v.z)
      const grainLight = .93+2.9*(grain-1)
      bark.setXYZ(k,grainLight,grainLight,grainLight)
    }
  }
  stem.computeVertexNormals()
  stem.setAttribute('color',bark)
  const barkPaint = wood.clone()
  barkPaint.vertexColors = true
  mesh(tree,stem,barkPaint)
  const snow = new T.MeshStandardMaterial({vertexColors:true,emissive:night.holiday.snowShade,roughness:1})
  boughs.forEach(([x,y,z,w,,,,fork],i) => {
    const base = trunk.getPointAt(fork)
    const bend = [x*.64,base.y+.035,z*.38]
    line(tree,wood,[base.toArray(),bend,[x,y+.08,z]],.032+w*.05)
    for (const side of [-1,1]) {
      const joint = [x+side*w*.29,base.y+.15,z*.74]
      line(tree,wood,[bend,joint,[x+side*w*.62,y+.075,z]],.025,6)
      line(tree,wood,[joint,[x+side*w*.40,y-.035,z+.08],[x+side*w*.38,y+.06,z+.12]],.014,4)
    }
    pad(tree,i,null)
    if (holiday.snow) pad(tree,i,snow)
  })
  needles(tree)
}

function baubles(tree: T.Group) {
  const lacquer = new T.MeshStandardMaterial({vertexColors:true,roughness:.28})
  const ball = rounded(1,16)
  const p = ball.attributes.position
  const glaze = new T.BufferAttribute(new Float32Array(p.count*3),3)
  for (let i=0;i<p.count;i++) {
    const light = .55 + .39*p.getY(i) - .29*p.getX(i)
    const reflection = Math.max(0, .86*p.getY(i) - .35*p.getX(i) + .37*p.getZ(i))**16
    glaze.setXYZ(i,light + .35*reflection,.024*light + .11*reflection,.017*light + .06*reflection)
  }
  ball.setAttribute('color',glaze)
  const glint = new T.MeshBasicMaterial({color:0xffdda9})
  for (const [x,y,z,r] of [[-.76,1.86,.30,.098],[.67,1.49,.30,.094],[.40,2.72,.32,.064]]) {
    line(tree,0xb07b35,[[x,y+r,z],[x+.02,y+.39,z-.08]],.006,3)
    cyl(tree,0xf4b64e,x,y+r,z,.031,.042)
    mesh(tree,ball,lacquer,x,y,z).scale.setScalar(r)
    oval(tree,glint,x-r*.32,y+r*.83,z+r*.46,r*.13)
  }
}

// In wire order from the top of the tree. The sockets stay in the room bake.
const cord = [
  [.14,3.145,.33],[-.075,2.99,.31],[-.36,2.815,.06],[-.55,2.445,.26],
  [-.28,2.33,.32],[.21,2.16,.355],[.53,2.24,.38],[.45,2.055,.38],
  [.25,1.93,.39],[-.05,1.515,.29],[-.37,1.53,.36],[-.61,1.57,.24],
]

// One camera-facing instance per bulb. The core and its amber falloff share
// a slow travelling pulse, without relighting or re-baking the room.
function garland(tree: T.Group, lights: T.Group) {
  // Tuck the wire behind the snow, and draw the halos just in front of it.
  const wire = cord.map(([x,y,z]) => [x,y-.105,z-.155])
  line(tree,0x81532a,wire,.004,48)
  const clock = {value:0}
  // Two crests travel down the wire, with slightly staggered neighbours.
  const material = new T.ShaderMaterial({
    uniforms: { time: clock, spacing: { value: 2*tau/cord.length } },
    transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: `
      uniform float time, spacing;
      varying vec2 local;
      varying float intensity;
      void main(){
        float i=float(gl_InstanceID);
        float pulse=.5+.5*sin(time*1.62-i*spacing+.16*sin(i*2.5));
        intensity=.12+.88*pow(max(0.,pulse),1.3);
        local=uv*2.-1.;
        vec4 center=modelViewMatrix*instanceMatrix[3];
        center.xy+=position.xy;
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader: `
      varying vec2 local;
      varying float intensity;
      void main(){
        float r=length(local);
        float core=1.-smoothstep(.043,.129,r);
        float halo=.60*exp(-r*6.)+.34*exp(-r*r*5.5);
        vec3 warm=vec3(1.,.56,.11)*halo*intensity;
        warm+=vec3(1.,.88,.52)*core*(.25+intensity);
        gl_FragColor=vec4(warm*${night.holiday.glow.toFixed(3)},1.);
      }`,
  })
  const bulbs = new T.InstancedMesh(new T.PlaneGeometry(.49,.49), material, cord.length)
  const matrix = new T.Matrix4()
  cord.forEach(([x,y,z],i) => {
    oval(tree,0xf3aa40,x,y,z,.026,.028,.026,1,8)
    bulbs.setMatrixAt(i, matrix.makeTranslation(x,y+.065,z+.10))
  })
  bulbs.renderOrder = 4
  lights.add(bulbs)
  return clock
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
  // Keep the shallow oval planter in front of the existing towel bucket.
  const planter = group(plant, 0, 0, .15)
  planter.scale.set(1, 1.22, .79)
  pot(planter)
  const crown = group(plant, 0, .14, 0)
  pine(crown)
  const lights = group(root, tree.position.x, crown.position.y, tree.position.z + plant.position.z)
  lights.visible = false
  if (holiday.baubles) baubles(crown)
  const clock = holiday.lights ? garland(crown, lights) : null
  if (holiday.gifts) presents(tree, targets)
  return (time: number) => {
    lights.visible = fixed.visible
    if (clock && lights.visible) clock.value = time
  }
}
