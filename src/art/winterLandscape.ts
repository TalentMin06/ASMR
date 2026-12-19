import * as T from 'three'
import { foreground, mountains, valley, valleyHeight } from './winterTerrain'

// Only the top of the viewport can see sky through the room. The moon uses
// screen proportions so it stays round even on a very wide orthographic view.
function nightSky() {
  const material = new T.ShaderMaterial({
    uniforms: { moon: { value: new T.Vector3() } },
    depthWrite: false,
    vertexShader: `
      varying vec2 coord;
      void main(){
        coord = vec2(uv.x, 1. - uv.y);
        gl_Position = vec4(position.x, .18 + .82 * uv.y, .99, 1.);
      }`,
    fragmentShader: `
      varying vec2 coord;
      uniform vec3 moon;
      void main(){
        vec3 night = mix(vec3(14.,23.,43.), vec3(62.,85.,126.), smoothstep(0.,.62,coord.y));
        float d = length((coord-moon.xy)*vec2(moon.z,1.));
        float aa = fwidth(d);
        night += vec3(95.,76.,53.)*exp(-78.*d*d);
        // Grid in screen space keeps the sparse star field still during a pan.
        vec2 cell = coord * vec2(moon.z,1.) * 18.;
        vec2 id = floor(cell);
        vec3 seed = fract(vec3(id.xyx)*vec3(.1031,.11369,.13787));
        seed += dot(seed, seed.yzx+19.19);
        seed = fract((seed.xxy+seed.yzz)*seed.zyx);
        vec2 p = abs(fract(cell)-.1-.8*seed.xy);
        float star = 1.-smoothstep(.0,.071,length(p));
        float crossStar = exp(-48.*min(p.x,p.y)-6.*max(p.x,p.y));
        night += vec3(1.,.94,.92)*(star*147.*seed.z*seed.z+step(.992,seed.z)*crossStar*320.);
        vec3 color = mix(night,vec3(255.,245.,222.),1.-smoothstep(.058-aa*.5,.058+aa*.5,d));
        gl_FragColor = sRGBTransferEOTF(vec4(color / 255., 1.));
        // Sub-LSB dithering keeps the deep blue gradient smooth in the 8-bit linear cache.
        float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))));
        gl_FragColor.rgb += (grain - .5) / 255.;
        #include <colorspace_fragment>
      }`,
  })
  const sky = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  sky.renderOrder = 1
  sky.frustumCulled = false
  return sky
}

// Two low ribbons tucked between ridges. Their feathered edges are vertex
// alpha, so there is no noise texture, scrolling pattern or global scene fog.
function mist(y: number, height: number, opacity: number, phase: number) {
  const geo = new T.PlaneGeometry(26, 1, 48, 8)
  const pos = geo.attributes.position
  const colors = []
  const color = new T.Color(0xa8c5ed)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), v = pos.getY(i) * 2
    const wave = Math.sin(x * 1.22 + phase)
    const h = height * (1 + .21 * Math.sin(1.82 * x) + .12 * wave)
    pos.setY(i, y + h * v + .13 * wave + .11 * Math.cos(.64 * x + phase))
    colors.push(color.r, color.g, color.b, opacity * (1 - v * v) ** 3 * (.82 + .18 * wave))
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  const veil = new T.Mesh(geo, new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
  }))
  veil.renderOrder = -4
  return veil
}

function lanterns() {
  const geo = new T.BufferGeometry()
  const positions = []
  const data = []
  // Uneven pockets of warm light across the valley, anchored to its surface.
  for (const [center, span, count] of [[-6.04, .83, 21], [-3.47, .84, 14], [-1.65, .63, 14],
    [-.43, .82, 29], [.77, .65, 24], [2.02, .68, 9], [4.6, .91, 17], [6.26, .75, 9]]) {
    for (let i = 0; i < count; i++) {
      const x = center + span * Math.sin(i * 2.4 + center)
      const v = .53 + .45 * Math.cos(i * 7.8 + center * 32)
      positions.push(x, valleyHeight(x) - .012 - .38 * v, 0)
      data.push(.5 + .5 * Math.sin(x * 41), v)
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('lamp', new T.Float32BufferAttribute(data, 2))
  return new T.Points(geo, new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { scale: { value: 1 } },
    vertexShader: `
      attribute vec2 lamp;
      uniform float scale;
      varying vec3 tint;
      void main(){
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        gl_PointSize = max(6., (.11 + lamp.x*lamp.x*.48)*scale);
        tint = mix(vec3(1.,.56,.22),vec3(1.,.73,.33),lamp.y);
      }`,
    fragmentShader: `
      varying vec3 tint;
      void main(){
        vec2 p = gl_PointCoord - .5;
        float r = length(p);
        float core = 1.-smoothstep(.047,.091,r);
        float halo = .42*exp(-23.*r*r);
        gl_FragColor = sRGBTransferEOTF(vec4(mix(tint,vec3(1.,.96,.68),core),min(1.,core+halo)));
        #include <colorspace_fragment>
      }`,
  }))
}

export function winterLandscape(scene: T.Scene, fixed: T.Scene, camera: T.OrthographicCamera) {
  const root = new T.Group()
  root.name = 'Winter landscape'
  // The local horizontal runs along the sill. Local Z measures relief toward
  // the viewer. Keep all the terrain farther away than the existing snowfall.
  root.quaternion.copy(camera.quaternion)
  const sky = nightSky()
  const lights = lanterns()
  lights.renderOrder = -5
  const surface = new T.MeshBasicMaterial({ vertexColors: true })
  const layers: { object: T.Object3D; rate: number }[] = []
  function add(name: string, object: T.Object3D, z: number, rate: number) {
    object.name = name
    object.position.z = z
    // Compress relief within each depth band. Steep slopes would otherwise
    // pick up the indoor contact shadows when baked in the full-room cache.
    object.scale.z = .42
    layers.push({ object, rate })
    root.add(object)
  }
  root.add(sky)
  add('Distant range', new T.Mesh(mountains(true), surface), -26, .13)
  add('High mist', mist(1.71, .91, .22, .6), -22, .18)
  add('Near range', new T.Mesh(mountains(false), surface), -19, .3)
  add('Valley', new T.Mesh(valley(), surface), -12, .3)
  add('Valley lights', lights, -9.9, .3)
  add('Low mist', mist(1.24, .72, .115, 2.9), -9, .32)
  add('Snow banks', new T.Mesh(foreground(), surface), -5.8, .58)
  return {
    resize(w: number, h: number, dpr: number, playing: boolean) {
      // With the entire room visible the camera cannot pan. Share the room's
      // existing colour/depth bake instead of redrawing the scenery every frame.
      const parent = camera.right === 11.2 ? fixed : scene
      if (root.parent !== parent) parent.add(root)
      const moon = sky.material.uniforms.moon.value
      const portrait = w / h < 1.32
      const x = playing ? .372 : portrait ? .23 : .194
      const y = playing ? (portrait ? .102 : .149)
                        : portrait ? .175 : .108
      moon.set(x, y / .41, w / (h * .41))
      lights.material.uniforms.scale.value = dpr * w / (camera.right - camera.left)
    },
    pan(x: number) {
      // Anchor relative to the existing camera and apply the screen displacement once.
      root.position.set(0, 1.48, -28).applyQuaternion(camera.quaternion).add(camera.position)
      for (const layer of layers) layer.object.position.x = -layer.rate * x
      root.updateMatrixWorld()
    },
  }
}
