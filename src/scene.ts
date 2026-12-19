import { Instances } from './art/instances'
import { Architecture } from './art/cache'
import * as T from 'three'
import { Capybara } from './art/capybara'
import { retreat } from './art/retreat'
import { batchSteam } from './art/water'
import { winterLandscape } from './art/winterLandscape'
import { pi, rand, v } from './art/model'
import { clamp, mix, pools, shelf, type Avatar, type Emote, type Point } from '../shared/world'

function snowfall(scene: T.Scene) {
  const pos = new Float32Array(480 * 3)
  for (let i = 0; i < pos.length; i++) pos[i] = rand()
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(pos, 3))
  // Keep the same seeds and quality subsets. Only submit the horizontal slice
  // that can reach the camera, including drift and the largest point radius.
  const byX = (a: number, b: number) => pos[a * 3] - pos[b * 3]
  const indices = (count: number) =>
    new T.BufferAttribute(Uint16Array.from({ length: count }, (_, i) => i).sort(byX), 1)
  const full = indices(480)
  const reduced = indices(220)
  function crop(center: number, width: number) {
    const order = geometry.index!.array
    const half = width * 0.5 + 0.14 + 3.3 / 65
    let start = 0, end = order.length
    while (start < end && pos[order[start] * 3] * 23 - 11.5 < center - half) start++
    while (end > start && pos[order[end - 1] * 3] * 23 - 11.5 > center + half) end--
    geometry.setDrawRange(start, end - start)
  }
  const uniforms = { time: { value: 0 }, scale: { value: 1 } }
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `uniform float time,scale;
   varying float alpha, shape;
   void main(){
     float r=position.z;
     shape=mod(floor(position.x*213.),3.);
     alpha=.31+r*.54;
     float f=fract(position.y-time*(.021+.048*r));
     vec3 p=vec3(position.x*23.-11.5+.14*sin(5.*position.y+time+position.x*5.),.7+f*8.3,-7.-r*.82);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
     gl_PointSize=(2.+10.*r*r*r)*scale;
   }`,
    fragmentShader: `varying float alpha, shape;
     void main(){
       vec2 p=mat2(.8,-.6,.6,.8)*(gl_PointCoord-.5);
       p.x*=1.72;
       float diamond=abs(p.x)+abs(p.y)-.5;
       float triangle=max(abs(p.x)*.88-p.y*.47-.21, p.y-.34);
       float crystal=max(max(abs(p.x)-.37,abs(p.y)-.42),abs(p.x+.7*p.y)-.5);
       float d=shape<1.?diamond:(shape<2.?triangle:crystal);
       float aa=clamp(fwidth(d)*.68,.21,.32);
       gl_FragColor=vec4(1.,1.,1.,alpha*(1.-smoothstep(-aa,aa,d)));
     }`,
  })
  const snow = new T.Points(geometry, material)
  snow.frustumCulled = false
  snow.renderOrder = -3
  scene.add(snow)
  return { geometry, uniforms, full, reduced, crop }
}
function lights(scene: T.Scene) {
  scene.add(new T.HemisphereLight(0xffdbbd, 0xc68484, 1.32))
  const sun = new T.DirectionalLight(0xffdfba, 1.54)
  sun.position.set(-6, 10, 5)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { near: 0.3, far: 35, left: -14, right: 14, top: 11, bottom: -11 })
  sun.shadow.normalBias = 0.024
  sun.shadow.bias = -0.00028
  scene.add(sun)
  const rim = new T.DirectionalLight(0xffedcc, 1.98)
  rim.position.set(2, 2, -6)
  scene.add(rim)
  for (const [x, y, z] of [
    [-9.5, 2, 3.45],
    [9.6, 2, 3.39],
    [-4.4, 1.83, -4.53],
    [4.4, 1.83, -4.51],
  ]) {
    const lamp = new T.PointLight(0xffa749, 7.8, 6, 1.9)
    lamp.position.set(x, y, z)
    scene.add(lamp)
  }
}
type Target =
  | { type: 'gift' }
  | { type: 'hat'; hat: number }
  | { type: 'pool'; index: number; pt: Point }
  | { type: 'floor'; pt: Point }
type Figure = { avatar: Avatar; model: Capybara; label: HTMLElement; soaking: number }
const seats = new Map<string, { pool: number; slot: number }>()
pools.forEach((b, pool) => b.slots.forEach((s, slot) => seats.set(s.id, { pool, slot })))
const preview: Avatar = {
  x: 0,
  y: -0.635,
  z: -0.57,
  id: 'preview',
  name: '',
  hat: 1,
  yaw: -0.14,
  seat: 'spring3',
  mode: 'soak',
  cuddle: false,
}
export class View {
  canvas: HTMLCanvasElement
  renderer: T.WebGLRenderer
  architecture: Architecture
  scene = new T.Scene()
  camera = new T.OrthographicCamera(-11.2, 11.2, 6.35, -6.35, 0.1, 90)
  instances = new Instances(this.scene)
  room = retreat(this.scene)
  private updateSteam = batchSteam(this.scene, this.room.baths)
  snow = snowfall(this.scene)
  private figures: Figure[] = []
  private projected = v()
  private sign = document.getElementById('partner')!
  private winter: ReturnType<typeof winterLandscape>
  players = new Map<string, Avatar>()
  me = ''
  playing = false
  names = false
  blocked = new Set<string>()
  quality = true
  pan = 0
  manual = 0
  time = 0
  last = 0
  width = 22.4
  baseDpr = 1
  frames = 0
  measured = 0
  scaled = false
  get self() {
    return this.players.get(this.me)
  }
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      powerPreference: 'high-performance',
    })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFSoftShadowMap
    lights(this.scene)
    this.camera.rotation.x = -pi * 0.19
    this.architecture = new Architecture(this.room.fixed, this.scene)
    this.winter = winterLandscape(this.scene, this.architecture.scene, this.camera)
    for (const obj of this.scene.children) if (obj instanceof T.DirectionalLight) obj.castShadow = false
    // Only visible bath groups and rigs change transforms after initialization.
    this.scene.updateMatrixWorld()
    this.scene.matrixWorldAutoUpdate = false
    for (const { surface } of this.room.baths) this.instances.prepare(surface)
    this.syncFigures()
    this.resize()
    let resizeTask = 0
    window.addEventListener('resize', () => {
      clearTimeout(resizeTask)
      resizeTask = window.setTimeout(() => this.resize(), 100)
    })
    canvas.addEventListener('webglcontextrestored', () => this.resize())
    requestAnimationFrame(this.frame)
  }
  enter() {
    this.playing = true
    this.winter.resize(innerWidth, innerHeight, this.baseDpr, true)
    this.room.holiday.visible = true
    this.architecture.bake(this.renderer, this.camera, this.quality)
    this.syncFigures()
  }
  resize() {
    const w = innerWidth,
      h = innerHeight
    const aspect = w / h
    this.width = clamp(aspect * 12.7, 6.17, 22.4)
    if (aspect >= 1.32) this.width = 22.4
    const cam = this.camera
    cam.left = -this.width / 2
    cam.right = this.width / 2
    cam.updateProjectionMatrix()
    const dpr = (this.baseDpr =
      Math.min(devicePixelRatio, this.quality ? 1.65 : 1) *
      Math.min(1, 1870 / w) *
      (this.quality ? 1 : 0.74))
    this.scaled = false
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    this.snow.uniforms.scale.value = (dpr * w) / this.width / 65
    this.snow.geometry.setIndex(this.quality ? this.snow.full : this.snow.reduced)
    this.winter.resize(w, h, dpr, this.playing)
    // Mount above the duck. Apply the edge clearance once per viewport,
    // so the frame and the shelf move by exactly the same amount when panning.
    const frameWidth = clamp(Math.min(w * .052, h * .09), 52, 90)
    this.sign.style.width = frameWidth + 'px'
    const edge = (11.2 - shelf.x - .64) * w / this.width - frameWidth / 2
    this.sign.style.setProperty('--rack-inset', Math.max(20, edge) + 'px')
    this.moveCamera(this.pan)
    this.architecture.bake(this.renderer, cam, this.quality)
  }
  moveCamera(x: number) {
    const range = (22.4 - this.width) * 0.5
    this.pan = clamp(x, -range, range)
    const cam = this.camera
    cam.position.set(this.pan, 28 * Math.sin(-cam.rotation.x), -4.66 + 28 * Math.cos(cam.rotation.x))
    cam.updateMatrixWorld()
    this.architecture.pan(this.width, this.pan)
    this.snow.crop(this.pan, this.width)
    const crop = (11.2 - this.pan - this.width / 2) * 100 / this.width
    this.sign.style.right = 'calc(var(--rack-inset) - ' + crop + '%)'
    this.winter.pan(this.pan)
  }
  drag(dx: number) {
    if (!this.playing || this.width === 22.4) return
    this.manual = performance.now() + 5000
    this.moveCamera(this.pan - (dx * this.width) / innerWidth)
  }
  find(x: number, y: number): Target {
    const ray = new T.Raycaster()
    ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera)
    const hit = ray.intersectObjects(this.room.targets, false)[0]
    if (hit?.object.userData.gift) return { type: 'gift' }
    if (hit) return { type: 'hat', hat: hit.object.userData.hat }
    const at = (h: number) => ray.ray.intersectPlane(new T.Plane(v(0, 1, 0), -h), v())!
    for (const [index, b] of pools.entries()) {
      const pt = at(b.water)
      if (((pt.x - b.x) / b.rx) ** 2 + ((pt.z - b.z) / b.rz) ** 2 < 1.065)
        return { type: 'pool', index, pt }
    }
    return { type: 'floor', pt: at(0) }
  }
  emote(id: string, kind: Emote) {
    const model = this.figures.find((f) => f.avatar.id === id)?.model
    if (model) model[kind === 'hi' ? 'wave' : 'love'] = this.time
  }
  // Join, leave, hide and equip are event-driven. The frame only samples existing rigs.
  syncFigures() {
    const now = performance.now()
    for (let i = this.figures.length - 1; i >= 0; i--) {
      const f = this.figures[i]
      const id = f.avatar.id
      if (this.playing ? this.players.has(id) && !this.blocked.has(id) : f.avatar === preview) continue
      f.label.remove()
      f.model.root.removeFromParent()
      f.model.heartPaint.dispose()
      f.model.shadow.material.dispose()
      this.figures.splice(i, 1)
    }
    for (const a of this.playing ? this.players.values() : [preview]) {
      if (this.blocked.has(a.id)) continue
      let f = this.figures.find((f) => f.avatar.id === a.id)
      if (!f) {
        const model = new Capybara()
        if (!this.playing) model.root.scale.setScalar(1.63)
        this.scene.add(model.root)
        const label = document.createElement('span')
        label.className = 'nickname'
        label.textContent = a.name
        label.hidden = true
        document.getElementById('names')!.append(label)
        f = { avatar: a, model, label, soaking: this.time }
        this.figures.push(f)
      } else if (f.avatar !== a) {
        if (a.mode === 'walk' && !f.model.first) f.model.walk.receive(a, now)
        else f.model.walk.clear()
        f.avatar = a
      }
      if (f.model.hatId !== a.hat) {
        f.model.equip(a.hat, this.time)
        this.instances.prepare(f.model.root)
      }
    }
  }
  frame = (now: number) => {
    requestAnimationFrame(this.frame)
    const dt = Math.min(0.32, (now - this.last) / 1000)
    const t = (this.time += dt)
    this.last = now
    for (let i = 0; i < this.figures.length; i++) {
      const { avatar, model } = this.figures[i]
      model.move(avatar, now, dt)
      if (
        avatar.id === this.me && this.width < 22.4 && now > this.manual &&
        this.sign.getAttribute('aria-expanded') !== 'true'
      ) {
        const x = mix(this.pan, model.root.position.x, 1 - Math.exp(-dt * 3.2))
        if (x !== this.pan) this.moveCamera(x)
      }
    }
    this.snow.uniforms.time.value = t
    this.instances.begin(this.camera)
    const { updates, baths } = this.room
    for (let i = 0; i < updates.length; i++) updates[i](t)
    for (let i = 0; i < baths.length; i++) {
      const { surface, updates, ripples, radius } = baths[i]
      surface.visible = Math.abs(surface.position.x - this.pan) <= this.width * 0.5 + radius
      if (!surface.visible) continue
      for (let j = 0; j < updates.length; j++) updates[j](t)
      for (let j = 0; j < ripples.length; j++) ripples[j].z = -1
      this.instances.add(surface)
    }
    this.updateSteam(this.camera)
    for (let i = 0; i < this.figures.length; i++) {
      const f = this.figures[i]
      const a = f.avatar
      const root = f.model.root
      const loc = root.position
      root.visible = Math.abs(loc.x - this.pan) < this.width * 0.5 + 1.55
      if (root.visible) {
        f.model.update(a, t, !this.playing)
        this.instances.add(root)
      }
      const hidden = !this.playing || !this.names || !root.visible
      if (f.label.hidden !== hidden) f.label.hidden = hidden
      if (!hidden) {
        const p = this.projected.copy(loc)
        p.y += a.hat ? 2.64 : 2.21
        p.project(this.camera)
        f.label.style.left = (p.x + 1) * 50 + '%'
        f.label.style.top = (1 - p.y) * 50 + '%'
      }
      if (a.mode !== 'soak') f.soaking = t
      if (a.seat) {
        const { pool, slot } = seats.get(a.seat)!
        const b = pools[pool]
        if (baths[pool].surface.visible && loc.y < b.water - 0.16)
          baths[pool].ripples[slot].set(loc.x - b.x, loc.z - b.z, this.playing ? t - f.soaking : 100)
      }
    }
    this.renderer.render(this.scene, this.camera)
    // Reduce the moving pass on devices under load. The full-resolution
    // architecture and native HTML controls survive resolution changes.
    this.frames++
    if (now - this.measured > 3000) {
      const fps = (this.frames * 1000) / (now - this.measured)
      const reduce = this.playing && this.players.size > 3 && (this.scaled || fps < 26)
      if (this.scaled !== reduce) {
        this.scaled = reduce
        this.renderer.setPixelRatio(this.baseDpr * (reduce ? 0.73 : 1))
      }
      this.measured = now
      this.frames = 0
    }
  }
}
