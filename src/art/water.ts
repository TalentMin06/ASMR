import * as T from 'three'
import { night } from './night'
import { frame } from './winterTerrain'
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
  const data = new T.InstancedBufferAttribute(new Float32Array(sprites.length * 3), 3)
  data.setUsage(T.DynamicDrawUsage)
  const quad = new T.PlaneGeometry(1, 1)
  quad.setAttribute('spinAlpha', data)
  // The unlit sprite goes straight from the sRGB canvas to the sRGB screen.
  // Avoid decoding and encoding every overlapping texel. The baked tea steam
  // still uses the original, color-managed texture.
  const screenMist = mist.clone()
  screenMist.colorSpace = T.NoColorSpace
  const material = new T.ShaderMaterial({
    uniforms: {
      mist: { value: screenMist },
      low: { value: new T.Color(night.steam.low).convertLinearToSRGB() },
      high: { value: new T.Color(night.steam.high).convertLinearToSRGB() },
      opacity: { value: night.steam.opacity },
      bend: { value: night.steam.bend },
      sill: { value: frame.sill / frame.height },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec3 spinAlpha;
      uniform vec3 low, high;
      uniform float opacity,bend,sill;
      varying vec4 mistLight;
      varying vec2 coords;
      void main(){
        coords=uv;
        float rise=spinAlpha.z;
        vec4 center=viewMatrix*instanceMatrix[3];
        vec2 size=vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        float c=cos(spinAlpha.x),s=sin(spinAlpha.x);
        // Fade to the original plume before its rotated bounds reach the
        // window. All four vertices share the same blend and colour.
        float top=center.y+.5*dot(abs(vec2(s,c)),size);
        float room=smoothstep(sill,sill+.11,.5-.5*top*projectionMatrix[1][1]);
        float fade=opacity*sin(3.141593*rise)*(1.38-1.08*rise);
        mistLight=mix(vec4(1.,1.,1.,spinAlpha.y),vec4(mix(low,high,rise),fade),room);
        center.x+=room*size.x*bend*sin(rise*5.+s*3.);
        size*=1.-room*vec2(.31-.16*rise,.08);
        center.xy+=mat2(c,s,-s,c)*(position.xy*size);
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader: `
      uniform sampler2D mist;
      varying vec2 coords;
      varying vec4 mistLight;
      void main(){
        gl_FragColor=texture2D(mist,coords)*mistLight;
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
      data.setXYZ(i, sprite.material.rotation, sprite.material.opacity, sprite.userData.rise)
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
      obj.userData.rise = u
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
 uniform float time,speed;
 uniform vec2 size,center;
 uniform vec3 deep,jadeColor,clearWater,skyLight,goldLight,glintColor,warmFill;
 uniform vec3 fillDirection;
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
   float t=time*speed;
   // Keep the shoreline and the bather waves on their original clock.
   float drift=time*.37;
   float n=noise(p*vec2(2.,6.)+vec2(drift,.0))+noise(p*vec2(4.,13.)-vec2(0,drift))*.45;
   float a=atan(coords.y,coords.x);
   float radius=length(coords);
   float d=radius*(1.+wild*(.033*sin(a*3.)+.022*sin(5.*a+1.2)))+.014*n;
   // Let the stones occlude the water. A receding ripple must not expose
   // the flat, dark basin beneath the shared spring.
   if(d>1. && radius>innerRim)discard;
   // The long swell sets depth and bends the two shorter, cross-flowing
   // wave bands. The reflected colours share their motion and break up together.
   vec2 q=p+center;
   float swell=noise(q*vec2(1.25,2.6)+vec2(.29*t,-.41*t)+.19*n);
   float fine=noise(q*vec2(5.2,24.)+vec2(-t*.42,.82*t)+vec2(.9*n,.62*swell));
   float wavelet=.47*n+.53*fine;
   float edge=smoothstep(.54,1.01,d);
   float body=.18+.41*smoothstep(.21,.84,swell)+.31*smoothstep(.54,.89,n);
   vec3 jade=mix(mix(jadeColor,clearWater,body),deep,.81*edge);
   jade*=.68+.23*wild+.16*smoothstep(.34,.61,wavelet);
   // Broken ribbons of window light and the nearest lanterns, never a mirror.
   float u=coords.x+(n-.72)*.39+(fine-.5)*.26;
   float strip=1.-smoothstep(.035,.49,abs(u+.09-.28*(swell-.5)));
   float sky=strip*(.065+.46*smoothstep(.48,.57,wavelet)+.33*smoothstep(.79,.95,n));
   float reflected=abs(abs(u+.13*(swell-.5))-.64);
   float lamp=(1.-smoothstep(.028,.275,reflected))*(.45+.48*swell);
   float spark=smoothstep(.69,.865,wavelet);
   float glint=smoothstep(.806,.928,wavelet);
   float seam=1.-smoothstep(.0,.044,abs(wavelet-.762));
   vec3 reflectedLight=skyLight*sky+goldLight*lamp*(.04+spark+.42*seam);
   // Catch the paired rear lamps in the spring and the right-hand lamp in Mist.
   float falloff=dot(vec3(1.,coords),fillDirection);
   // Concentrate the extra amber in broken glints, leaving the open water teal.
   float ribbon=(1.-smoothstep(.07,.36,reflected))*smoothstep(.43,.67,fine);
   float glimmer=falloff*(lamp*(.86+1.52*spark+.8*seam)+1.58*ribbon);
   jade.b*=1.-min(.47,warmFill.r*glimmer);
   reflectedLight+=warmFill*(.08*falloff+glimmer);
   jade+=reflectedLight*(1.-.47*edge);
   jade+=glintColor*(glint+.18*seam)*(.35+.65*swell);
   jade+=glintColor*(1.-smoothstep(0.,.013,abs(d-.93)))*(.22+.39*fine);
   for(int i=0;i<4;i++){
     float age=ripples[i].z;
     if(age<0.)continue;
     float r=length(p-ripples[i].xy)+.033*n;
     float wave=(age>90.?1.58:.93)+.049*sin(time*2.)+.002*sin(21.*a);
     float w=abs(r-wave);
     float ripple=(1.-smoothstep(.0,.033,w))*.76+(1.-smoothstep(.0,.022,abs(w-.12)))*.38;
     ripple+=max(0.,sin(31.*(r-age*.4)))*max(0.,1.-age*.31)*(1.-smoothstep(0.,.48,abs(r-.8-age*.46)));
     jade+=ripple*vec3(.47,.68,.58);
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
const colors = [0x787792, 0x736c85, 0xa69aac, 0x998e9f, 0x827e94, 0x5e5c75, 0x918aa1, 0xb0a0a9]
export function barrel(p: T.Object3D, rx: number, rz: number, h: number) {
  const base = group(p)
  base.scale.set(rx, h, rz)
  cyl(base, timber(0x774021), 0, 0.31, 0, 0.966, 0.62, 0.92, 56)
  const n = 48
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n
    const plank = box(
      base,
      timber([0xc58c71, 0xb37b66, 0xb67962, 0xd59b7e][i % 4]),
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
  ring(base, timber(0xf5bf94), 0, 1, 0, 0.946, 0.055, 64)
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
        rock(g, x * 1.112, 0.098, z * 1.112, 0.268, 0.15, 0.23, 0x77738d).rotation.y = a
        oval(
          g,
          mat(night.stone.moss, granite),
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
  const palette = night.water
  const mistBath = b.id === 'mist'
  const fillStrength = shared ? night.fill.spring : mistBath ? night.fill.mist : 0
  const uniform = {
    time: { value: 0 },
    speed: { value: palette.speed },
    center: { value: new T.Vector2(b.x, b.z) },
    deep: { value: new T.Color(palette.deep) },
    jadeColor: { value: new T.Color(palette.jade) },
    clearWater: { value: new T.Color(palette.clear) },
    skyLight: { value: new T.Color(palette.sky).multiplyScalar(palette.skyStrength) },
    goldLight: { value: new T.Color(palette.gold).multiplyScalar(palette.goldStrength) },
    glintColor: { value: new T.Color(palette.foam).multiplyScalar(palette.glint) },
    warmFill: { value: new T.Color(night.fill.color).multiplyScalar(fillStrength) },
    fillDirection: { value: mistBath ? new T.Vector3(1.16, .55, .46) : new T.Vector3(.94, 0, -.48) },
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
