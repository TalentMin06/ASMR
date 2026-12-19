import * as T from 'three'
import { frame } from './winterTerrain'

// Pixel sizes refer to the 1768 × 889 layout. Speed and wind are pixels/second
// and pixels of displacement respectively. Low quality keeps all three depths.
export const snowSettings = {
  seed: 82991,
  maximum: 1050,
  wind: 23,
  gust: 13,
  bands: [
    { name: 'fine', depth: 52, rate: .19, count: 540, low: 218,
      size: [1.1, 2.7], alpha: [.13, .46], speed: [7, 15], wander: 4, defocus: 0 },
    { name: 'middle', depth: 37, rate: .61, count: 254, low: 114,
      size: [2, 5.6], alpha: [.28, .65], speed: [14, 28], wander: 10, defocus: .04 },
    { name: 'close', depth: 31, rate: 1, count: 146, low: 72,
      size: [3.5, 8.4], alpha: [.36, .84], speed: [24, 48], wander: 18, defocus: .14 },
  ],
}

export function snowfall(root: T.Group) {
  const clock = { value: 0 }, scale = { value: 1 }
  const { wind, gust, bands, maximum } = snowSettings
  const vertexShader = `
    uniform float time, scale;
    varying float blur;
    uniform vec2 breeze;
    uniform float wander;
    attribute vec4 flake;
    varying vec4 shape;
    void main() {
      float phase = position.z;
      float s = time * (.52 + .33 * fract(phase * 23.)) + phase;
      float sway = sin(time*.117 + position.y*.002) * breeze.x
                 + sin(time*.297 + position.x*.004 + phase*.03) * breeze.y;
      float x = position.x + sway + wander*(.73*sin(s)+.27*cos(s*1.67 + phase));
      float y = mod(position.y + time*flake.z + 1.8*sin(s*.81), 380.);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(x,190.-y,0.,1.);
      float roll = .58*sin(.67*s) + .29*cos(phase);
      float soft = step(.5,flake.w);
      float width = mix(.76+.19*cos(s*.83), 1., soft);
      float radius = flake.x * scale;
      gl_PointSize = max(2., radius);
      shape = vec4(cos(roll),sin(roll),1./width,
                   flake.y*(.9+.1*sin(s))*min(1.,radius/1.1));
      blur = soft;
    }`
  const shader = {
    transparent: true, depthWrite: false,
    vertexShader,
    fragmentShader: `
      varying vec4 shape;
      varying float blur;
      void main(){
        vec2 p = gl_PointCoord - .5;
        p = mat2(shape.x,shape.y,-shape.y,shape.x)*p;
        p.x *= shape.z;
        float r2 = dot(p,p);
        float grain = 1.-smoothstep(.012,.212,r2);
        float bokeh = exp(-14.*r2)*(1.-smoothstep(.16,.25,r2));
        gl_FragColor = vec4(.95,.97,1., shape.w*mix(grain,bokeh,blur));
      }`,
  }

  // The flake layout is independent of the room's seeded art stream.
  let state = snowSettings.seed
  const random = () => (state = state * 16807 % 2147483647) / 2147483647
  const sample = ([a, b]: number[]) => a + (b - a) * random()
  const total = bands.reduce((n, b) => n + b.count, 0)
  if (total > maximum || bands.some(b => b.low > b.count)) throw new Error('Snowfall exceeds the particle budget')
  const passes = bands.map(band => {
    const { count, low, rate, depth, wander } = band
    const positions = new Float32Array(count * 3)
    const flakes = new Float32Array(count * 4)
    const margin = (wind + gust) * rate + wander + 12
    const half = frame.width / 2 + margin + 30
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (2 * random() - 1) * half
      positions[i * 3 + 1] = random() * 380
      positions[i * 3 + 2] = random() * 63
      const blurred = random() < band.defocus
      flakes[i * 4] = sample(band.size) * (blurred ? 1.94 : 1)
      flakes[i * 4 + 1] = sample(band.alpha) * (blurred ? .55 : 1)
      flakes[i * 4 + 2] = sample(band.speed)
      flakes[i * 4 + 3] = blurred ? 1 : 0
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
    geometry.setAttribute('flake', new T.BufferAttribute(flakes, 4))
    const indices = (n: number) => new T.BufferAttribute(
      Uint16Array.from({ length: n }, (_, i) => i).sort((a, b) => positions[a * 3] - positions[b * 3]), 1)
    const full = indices(count), reduced = indices(low)
    const material = new T.ShaderMaterial(shader)
    material.uniforms = {
      time: clock, scale, wander: { value: wander },
      breeze: { value: new T.Vector2(wind * rate, gust * rate) },
    }
    const points = new T.Points(geometry, material)
    points.name = band.name
    points.frustumCulled = false
    points.renderOrder = -depth
    points.position.set(0, frame.height / 2 - 170, -depth)
    root.add(points)
    return { points, geometry, full, reduced, rate, margin }
  })
  let halfView = frame.width / 2, last = Infinity
  return {
    passes,
    resize(width: number, pixels: number, high: boolean) {
      halfView = frame.width / 2 * width / 22.4
      scale.value = pixels / (2 * halfView)
      for (const { geometry, full, reduced } of passes) geometry.setIndex(high ? full : reduced)
      last = Infinity
    },
    update(time: number, shift: number) {
      clock.value = time
      if (shift === last) return
      last = shift
      for (let i = 0; i < passes.length; i++) {
        const { points, geometry, rate, margin } = passes[i]
        const x = shift * rate
        points.position.x = -x
        const order = geometry.index!.array
        const pos = geometry.attributes.position.array
        let start = 0, end = order.length
        while (start < end && pos[order[start] * 3] < x - halfView - margin) start++
        while (end > start && pos[order[end - 1] * 3] > x + halfView + margin) end--
        geometry.setDrawRange(start, end - start)
      }
    },
  }
}
