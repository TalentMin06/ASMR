import * as T from 'three'
import { type Pool } from '../../shared/world'
import {
  box,
  canvasMap,
  cos,
  cyl,
  granite,
  group,
  mat,
  mesh,
  oval,
  pi,
  plush,
  rand,
  ring,
  rounded,
  sin,
  stain,
  tau,
  timber,
  v,
} from './model'
import { citrus } from './accessories'

const mist = canvasMap(128, 128, (c) => {
  for (let i = 0; i < 94; i++) {
    const x = 64 + rand() * 48 - 24,
      y = 64 + rand() * 72 - 36,
      r = rand() * 18 + 8
    const g = c.createRadialGradient(x, y, 1, x, y, r)
    g.addColorStop(0, '#fff9ed42')
    g.addColorStop(1, '#fff9ed00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  }
})
type Update = (t: number) => void

// Reuse the existing sprite pool and its animation. Submit the visible quads in
// one draw, in the same back-to-front order as Three's transparent sprite pass.
export function batchSteam(scene: T.Scene, baths: ReturnType<typeof pool>[]) {
  const sprites: T.Sprite[] = []
  for (const { surface } of baths)
    for (const child of surface.children)
      if (child instanceof T.Sprite) {
        child.visible = false
        sprites.push(child)
      }
  const order = sprites.slice()
  const depth = new Float64Array(sprites.length)
  const data = new T.InstancedBufferAttribute(new Float32Array(sprites.length * 2), 2)
  data.setUsage(T.DynamicDrawUsage)
  const quad = new T.PlaneGeometry(1, 1)
  quad.setAttribute('spinAlpha', data)
  // The unlit sprite goes straight from the sRGB canvas to the sRGB screen.
  // Avoid decoding and encoding every overlapping texel. The baked tea steam
  // still uses the original, color-managed texture.
  const screenMist = mist.clone()
  screenMist.colorSpace = T.NoColorSpace
  const material = new T.ShaderMaterial({
    uniforms: { mist: { value: screenMist } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec2 spinAlpha;
      varying vec2 coords;
      varying float alpha;
      void main(){
        coords=uv;
        alpha=spinAlpha.y;
        vec4 center=viewMatrix*instanceMatrix[3];
        vec2 offset=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        float c=cos(spinAlpha.x),s=sin(spinAlpha.x);
        center.xy+=mat2(c,s,-s,c)*offset;
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader: `
      uniform sampler2D mist;
      varying vec2 coords;
      varying float alpha;
      void main(){
        gl_FragColor=texture2D(mist,coords);
        gl_FragColor.a*=alpha;
        if(gl_FragColor.a==0.)discard;
      }`,
  })
  const mesh = new T.InstancedMesh(quad, material, sprites.length)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  scene.add(mesh)
  return (camera: T.OrthographicCamera) => {
    const view = camera.matrixWorldInverse.elements
    let count = 0
    for (let i = 0; i < sprites.length; i++) {
      const sprite = sprites[i]
      if (!sprite.parent!.visible) continue
      const m = sprite.matrixWorld.elements
      const radius = 0.5 * Math.sqrt(m[0] * m[0] + m[5] * m[5])
      if (Math.abs(m[12] - camera.position.x) > camera.right + radius) continue
      if (Math.abs(view[5] * m[13] + view[9] * m[14] + view[13]) > camera.top + radius) continue
      const z = view[6] * m[13] + view[10] * m[14]
      let j = count++
      while (j > 0 && depth[j - 1] > z) {
        depth[j] = depth[j - 1]
        order[j] = order[j - 1]
        j--
      }
      depth[j] = z
      order[j] = sprite
    }
    mesh.count = count
    for (let i = 0; i < count; i++) {
      const sprite = order[i]
      mesh.setMatrixAt(i, sprite.matrixWorld)
      data.setXY(i, sprite.material.rotation, sprite.material.opacity)
    }
    mesh.instanceMatrix.needsUpdate = data.needsUpdate = true
  }
}

export function steam(
  p: T.Object3D,
  x: number,
  y: number,
  z: number,
  k: number,
  count: number,
  updates: Update[],
) {
  for (let i = 0; i < count; i++) {
    const obj = new T.Sprite(new T.SpriteMaterial({ map: mist, transparent: true, depthWrite: false }))
    obj.renderOrder = 5
    p.add(obj)
    const f = rand(),
      dx = (rand() - 0.5) * k * 0.66,
      period = 5 + rand() * 4
    updates.push((t) => {
      const u = (t / period + f) % 1
      obj.position.set(
        x + dx + (0.12 * sin(t * 0.95 + f * 4) + u * 0.17) * k,
        y + u * k * 2.31,
        z + 0.14 * sin(f * 55 + u),
      )
      obj.material.rotation = 0.28 * sin(u * 7 + f * 12)
      obj.scale.set((0.53 + u * 1.49) * k, (0.99 + u * 1.28) * k, 1)
      obj.material.opacity = 0.177 * sin(pi * u) * (1.1 - u * 0.51)
    })
  }
}
const waterShader = `
 varying vec2 coords;
 uniform float time;
 uniform vec2 size;
 uniform float wild;
 uniform float innerRim;
 uniform vec3 ripples[4];
 float hash(vec2 p){
   vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
   a+=dot(a,a.yzx+33.33);
   return fract((a.x+a.y)*a.z);
 }
 float noise(vec2 p){
   vec2 i=floor(p),f=fract(p);
   f=f*f*(3.-2.*f);
   return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
 }
 void main(){
   vec2 p=coords*size;
   float t=time*.37;
   float n=noise(p*vec2(2.,6.)+vec2(t,.0))+noise(p*vec2(4.,13.)-vec2(0,t))*.45;
   float a=atan(coords.y,coords.x);
   float radius=length(coords);
   float d=radius*(1.+wild*(.033*sin(a*3.)+.022*sin(5.*a+1.2)))+.014*n;
   // Let the stones occlude the water. A receding ripple must not expose
   // the flat, dark basin beneath the shared spring.
   if(d>1. && radius>innerRim)discard;
   float caustics=noise(2.7*p+n*.43+t*.32);
   vec3 jade=mix(vec3(.012,.19,.214),vec3(.233,.76,.604),.28+.32*caustics+.24*n);
   jade+=vec3(.03,.065,.072)*sin(7.*caustics+3.*n);
   jade*=1.-.57*smoothstep(.71,1.03,d);
   float glint=smoothstep(.94,1.25,n);
   float line=1.-smoothstep(.0,.07,abs(n-.82));
   float gold=pow(abs(sin(p.x*1.6+.88+n*.5)),8.)*(1.-smoothstep(-.92,.55,coords.y));
   jade+=vec3(.91,.61,.24)*gold*(glint+.22+n*.23+line*.38);
   jade+=vec3(.57,.71,.75)*(glint*.63+line*.098);
   jade+=vec3(.6,.86,.83)*(1.-smoothstep(.0,.015,abs(d-.93)))*(.5+.35*sin(9.*a));
   for(int i=0;i<4;i++){
     float age=ripples[i].z;
     if(age<0.)continue;
     float r=length(p-ripples[i].xy)+.033*n;
     float wave=(age>90.?1.58:.93)+.049*sin(time*2.)+.002*sin(21.*a);
     float w=abs(r-wave);
     float ripple=(1.-smoothstep(.0,.033,w))*.76+(1.-smoothstep(.0,.022,abs(w-.12)))*.38;
     ripple+=max(0.,sin(31.*(r-age*.4)))*max(0.,1.-age*.31)*(1.-smoothstep(0.,.48,abs(r-.8-age*.46)));
     jade+=ripple*vec3(.64,.8,.68);
     jade*=.57+.43*smoothstep(wave-.3,wave+.18,r);
   }
   gl_FragColor=vec4(jade,.94);
   #include <colorspace_fragment>
 }`
export function rock(
  p: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: number,
) {
  const a = rand() * 6
  const geo = rounded(0.74 + rand() * 0.23, 18, (q) => {
    const f = 1 + 0.061 * sin(4.1 * q.x + 2.3 * q.z + a) + 0.054 * cos(q.y * 4 + q.z * 4)
    q.multiplyScalar(f)
    q.x += 0.084 * q.y
  })
  const m = mesh(p, geo, mat(color, granite), x, y, z)
  m.scale.set(w, h, d)
  m.rotation.x = (rand() - 0.5) * 0.31
  m.rotation.z = (rand() - 0.5) * 0.32
  return m
}
const colors = [0x928174, 0x836f63, 0xc6aea0, 0xb9a596, 0x9c938d, 0x736b65, 0xaaa096, 0xd0b7a0]
export function barrel(p: T.Object3D, rx: number, rz: number, h: number) {
  const base = group(p)
  base.scale.set(rx, h, rz)
  cyl(base, timber(0x774021), 0, 0.31, 0, 0.966, 0.62, 0.92, 56)
  const n = 48
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n
    const plank = box(
      base,
      timber([0xe09e5d, 0xdf9151, 0xda8b4b, 0xeaae70][i % 4]),
      0.943 * sin(a),
      0.51,
      0.943 * cos(a),
      0.134,
      1,
      0.106,
      0.014,
    )
    plank.rotation.y = a
  }
  for (const y of [0.21, 0.78]) {
    mesh(
      base,
      new T.CylinderGeometry(1.006, 1.006, 0.075, 64, 1, true),
      mat(0x81543a, undefined, 0.44),
      0,
      y,
      0,
    )
    ring(base, 0xe5a85f, 0, y + 0.036, 0, 1.001, 0.009, 64)
  }
  ring(base, timber(0xffc37a), 0, 1, 0, 0.946, 0.055, 64)
}
export function pool(p: T.Object3D, waterParent: T.Object3D, b: Pool) {
  const updates: Update[] = []
  const { rx, rz, water: h, tub } = b
  const g = group(p, b.x, 0, b.z)
  const surface = group(waterParent, b.x, h, b.z)
  stain(g, 0, 0.012, 0, rx * 3.76, rz * 3.91, 0.85)
  if (tub) {
    barrel(g, rx, rz, h + 0.108)
    const linen = group(g)
    const a = b.slots.length === 1 ? 0.62 : -0.68
    linen.position.set(rx * sin(a), h + 0.16, rz * cos(a))
    linen.rotation.y = Math.atan2(sin(a) / rx, cos(a) / rz)
    const cloth = mat(0xfff4dd, plush)
    for (let i = -1; i <= 1; i++) {
      box(linen, cloth, i * 0.235, -0.219, 0.08, 0.277, 0.57, 0.119, 0.059, 3)
      box(linen, cloth, i * 0.235, 0.022, -0.107, 0.281, 0.139, 0.45, 0.064, 3)
    }
    box(linen, 0xa3bfaf, 0, -0.413, 0.142, 0.733, 0.033, 0.01, 0.005)
  } else {
    const length = Math.PI * (rx + rz)
    const count = Math.round(length / 1.03)
    for (let i = 0; i < count; i++) {
      const a = (tau * i) / count,
        r = 0.955 + 0.034 * sin(3 * a) + 0.017 * cos(a * 5)
      const x = rx * r * cos(a),
        z = rz * r * sin(a)
      const w = 0.57 + rand() * 0.32,
        h = 0.188 + rand() * 0.219 + Math.max(0, -sin(a)) * 0.254
      const m = rock(
        g,
        x,
        0.145,
        z,
        w,
        h,
        0.406 + rand() * 0.15,
        colors[Math.floor(rand() * colors.length)],
      )
      m.rotation.y = Math.atan2(rz * cos(a), rx * sin(a))
      stain(g, x, 0.016, z, 2.81, 2.63, 0.73)
      if (rand() > 0.62) {
        rock(g, x * 1.112, 0.098, z * 1.112, 0.268, 0.15, 0.23, 0x9e9282).rotation.y = a
        oval(
          g,
          mat(0x859242, granite),
          x,
          0.135 + h * 0.93,
          z,
          w * 0.54,
          0.079,
          0.279,
          0.96,
          12,
        ).rotation.y = m.rotation.y
      }
    }
  }
  const w = rx * (tub ? 0.925 : 0.944),
    d = rz * (tub ? 0.925 : 0.918)
  const shared = b.id === 'spring'
  // Keep the large basin out of the multisampled rock cache. A shallow bed
  // in the live depth pass stays behind the water, including its front lip.
  const bed = new T.MeshBasicMaterial({ color: 0x244642 })
  const fill = shared
    ? cyl(surface, bed, 0, -.018, 0, w, .016, w, 80)
    : cyl(g, bed, 0, h - .082, 0, w, .113, w, 80)
  fill.scale.z = d / w
  const ripples = Array.from({ length: 4 }, () => v(0, 0, -1))
  const uniform = {
    time: { value: 0 },
    wild: { value: tub ? 0 : 1 },
    innerRim: { value: shared ? 1.025 : 0 },
    size: { value: new T.Vector2(w, d) },
    ripples: { value: ripples },
  }
  const water = mesh(
    surface,
    new T.PlaneGeometry(2.1, 2.1),
    new T.ShaderMaterial({
      uniforms: uniform,
      vertexShader:
        'varying vec2 coords; void main(){ coords=vec2(position.x,-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: waterShader,
      transparent: true,
      depthWrite: true,
    }),
  )
  water.scale.set(w, d, 1)
  water.rotation.x = -pi / 2
  water.renderOrder = 1
  updates.push((t) => (uniform.time.value = t))
  const fruits = tub ? 2 : rx > 3 ? 6 : 3
  for (let i = 0; i < fruits; i++) {
    const a = ((i + 0.21) * tau) / fruits,
      x = cos(a) * w * 0.72,
      z = sin(a) * d * 0.68
    const fruit = citrus(surface, x, -0.109, z, 0.52 + rand() * 0.21)
    fruit.rotation.y = a
    const wave = ring(
      surface,
      new T.MeshBasicMaterial({ color: 0xfff4c6, transparent: true, opacity: 0.66 }),
      x,
      0.013,
      z,
      0.22,
      0.01,
      32,
    )
    wave.renderOrder = 2
    updates.push((t) => {
      fruit.position.y = -0.123 + 0.022 * sin(1.8 * t + a)
      fruit.rotation.z = 0.18 * sin(t + a)
      wave.scale.setScalar(1 + 0.119 * sin(t * 1.8 + a))
    })
  }
  for (let i = 0; i < Math.ceil(rx * 1.73); i++) {
    const a = ((i + 0.36) * tau) / Math.ceil(rx * 1.73)
    steam(surface, w * 0.71 * cos(a), 0.02, d * 0.54 * sin(a) - 0.22, 0.96 + rand() * 0.36, 5, updates)
  }
  // Allow for the outermost plume, its drift and its rotated sprite at full size.
  const radius = Math.max(w * 1.05, w * 0.71 + 1.32 * (0.33 + 0.29 + 1.52))
  return { surface, updates, ripples, radius }
}
