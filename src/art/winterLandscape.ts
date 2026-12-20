import * as T from 'three'
import type { Architecture } from './cache'
import { atlas, frame, strips } from './winterTerrain'
import startSheet from './satoyama-start.webp?inline'

const units = 22.4 / frame.width
type Strip = keyof typeof strips
type Layer = {
  name: Strip
  depth: number
  rate: number
  top?: number
  height?: number
  opacity?: number
  drift?: number
  clip?: [number, number]
}

// The three gaps in draw order are reserved for the snowfall passes.
// Each terrace carries its own shadows, window light and snow beneath the houses.
const layers: Layer[] = [
  { name: 'clouds', depth: 71, rate: 0, drift: 22, clip: [0, 264] },
  { name: 'peak', depth: 64, rate: .05, clip: [119, 267] },
  { name: 'hills', depth: 58, rate: .12, clip: [157, 306] },
  { name: 'mist', depth: 55, rate: .12, top: 165, height: 136, opacity: .15, drift: 35 },
  { name: 'forest', depth: 49, rate: .28, clip: [186, 320] },
  { name: 'hamlet', depth: 45, rate: .35, clip: [232, 337] },
  { name: 'mist', depth: 43, rate: .35, top: 224, height: 90, opacity: .22, drift: -26 },
  { name: 'village', depth: 40, rate: .48, clip: [251, 344] },
  { name: 'banks', depth: 34, rate: .8 },
]

// Issue one draw per group between two snowfall passes. The individual cards
// retain their own depth, UV rectangle, fade and vertex-shader displacement.
function cards(first: number, end: number, material: T.ShaderMaterial) {
  const positions: number[] = [], uvs: number[] = [], styles: number[] = [], indices: number[] = []
  for (let i = first; i < end; i++) {
    const { name, depth, opacity = 1 } = layers[i]
    const strip = strips[name]
    const top = layers[i].top ?? strip.top
    const height = layers[i].height ?? (strip.bottom - strip.top)
    const width = name === 'mist' ? atlas.width : strip.width
    function quad(left: number, right: number, y: number, bottom = top + height) {
      const start = positions.length / 3
      for (const v of [(y - top) / height, (bottom - top) / height]) {
        for (const u of [left / width, right / width]) {
          positions.push((u - .5) * width, frame.height / 2 - top - v * height, -depth)
          uvs.push((strip.x + .5 + u * (strip.width - 1)) / atlas.width,
            1 - (strip.y + .5 + v * (strip.bottom - strip.top - 1)) / atlas.height)
          styles.push(i, opacity)
        }
      }
      indices.push(start, start + 2, start + 1, start + 1, start + 2, start + 3)
    }
    // Skip the large transparent space between the two groups of cedars.
    if (name === 'banks') {
      quad(0, 405, top)
      quad(405, 690, 165)
      quad(690, 1410, 290)
      quad(1410, width, 94)
    } else {
      // Omit transparent margins and the parts always below the next ridge.
      const clip = layers[i].clip
      quad(0, width, clip?.[0] ?? top, clip?.[1])
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geo.setAttribute('layer', new T.Float32BufferAttribute(styles, 2))
  geo.setIndex(indices)
  const mesh = new T.Mesh(geo, material)
  mesh.name = layers[first].name
  mesh.renderOrder = -layers[first].depth
  return mesh
}

// The room cache contains additive lantern spill in the otherwise empty window.
// Put only that spill back over the outdoors. The same depth buffer rejects the
// lanterns, wooden posts, plants and all other solid indoor surfaces.
function lanternSpill(room: Architecture) {
  // Crop the additive pass to the two light footprints above the sill.
  const h = frame.sill - 2
  const geo = new T.PlaneGeometry(frame.width, h, 3, 1)
  const { position, uv } = geo.attributes
  const edges = [0, .2, .8, 1]
  for (let i = 0; i < position.count; i++) {
    const u = edges[i % 4]
    position.setX(i, frame.width * (u - .5))
    uv.setXY(i, u, 1 - (1 - uv.getY(i)) * h / frame.height)
  }
  geo.setIndex([0, 4, 1, 4, 5, 1, 2, 6, 3, 6, 7, 3])
  const mat = new T.ShaderMaterial({
    uniforms: { cache: { value: room.shaded.texture } },
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      varying vec2 coord;
      void main(){
        coord = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform sampler2D cache;
      varying vec2 coord;
      void main(){
        vec3 light = texture2D(cache,coord).rgb;
        gl_FragColor = vec4(light*vec3(1.25,1.65,1.8),1.);
      }`,
  })
  const spill = new T.Mesh(geo, mat)
  spill.position.set(0, (frame.height - h) / 2, -30)
  spill.renderOrder = -29
  spill.name = 'lantern spill'
  return spill
}

export function winterLandscape(scene: T.Scene, camera: T.OrthographicCamera, room: Architecture) {
  const root = new T.Group()
  root.name = 'Winter landscape'
  root.quaternion.copy(camera.quaternion)
  root.scale.set(units, 12.7 / frame.height, 1)
  scene.add(root)

  const offsets = new Float32Array(layers.length)
  // The inline quarter-size atlas has the same gutters and UVs. Either image
  // can start the first frame, but only the full sheet may replace another.
  const loader = new T.TextureLoader()
  const sheet = { value: null as T.Texture | null }
  const loaded = { value: false }
  async function loadSheet(url: string) {
    const texture = await loader.loadAsync(url)
    if (url === startSheet && sheet.value) {
      texture.dispose()
      return
    }
    texture.premultiplyAlpha = true
    texture.minFilter = T.LinearMipmapNearestFilter
    sheet.value?.dispose()
    sheet.value = texture
    loaded.value = true
  }
  const ready = Promise.any([loadSheet('/satoyama.webp'), loadSheet(startSheet)])
    .catch(error => console.warn('Winter landscape unavailable', error))
  const paint = new T.ShaderMaterial({
    uniforms: { sheet, offsets: { value: offsets }, loaded, bias: { value: 0 } },
    transparent: true, premultipliedAlpha: true, depthWrite: false,
    vertexShader: `
      attribute vec2 layer;
      uniform float offsets[${layers.length}];
      varying vec2 coord;
      varying float opacity;
      void main(){
        coord = uv;
        opacity = layer.y;
        vec3 p = position;
        p.x += offsets[int(layer.x)];
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      uniform sampler2D sheet;
      uniform bool loaded;
      uniform float bias;
      varying vec2 coord;
      varying float opacity;
      void main(){
        gl_FragColor = loaded ? texture2D(sheet,coord,bias)*opacity : vec4(.13,.2,.33,1.);
      }`,
  })
  const mountains = cards(0, 4, paint)
  root.add(mountains, cards(4, 8, paint), cards(8, layers.length, paint))
  const spill = lanternSpill(room)
  root.add(spill)
  const weather = layers.flatMap((layer, i) => layer.drift ? [i] : [])
  let shift = 0
  return {
    root, layers, ready,
    quality(high: boolean) {
      // Omit only the high wisp (last quad). Mipmaps keep the same atlas
      // usable across device resolutions without downloading a second copy.
      mountains.geometry.setDrawRange(0, mountains.geometry.index!.count - (high ? 0 : 6))
      paint.uniforms.bias.value = high ? -.14 : .28
    },
    pan() {
      // The room camera already clamps to its current travel and damps follow.
      // A full-room projection always has zero travel, even after a resize.
      const width = camera.right - camera.left
      const travel = Math.max(0, (22.4 - width) / 2)
      shift = travel ? camera.position.x / units : 0
      root.position.copy(camera.position)
      spill.position.x = -shift
      for (let i = 0; i < layers.length; i++) {
        const { name, rate } = layers[i]
        const anchor = name === 'peak' ? 201 * width / 22.4 : 0
        offsets[i] = anchor - shift * rate
      }
    },
    update(t: number) {
      // Weather never feeds back into the static cards or snow parallax.
      for (let j = 0; j < weather.length; j++) {
        const i = weather[j]
        offsets[i] = -shift * layers[i].rate + layers[i].drift! * Math.sin(t * (.026 + .004 * i))
      }
      return shift
    },
  }
}
