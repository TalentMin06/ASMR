import * as T from 'three'
import { roomSize } from '../../shared/world'
import type { Capybara } from './capybara'
import { night } from './night'

// In a two-unit tile this tolerance is a fraction of a texel. Ignore depth
// since the mask is just the union of the projected parts.
function moved(a: T.Matrix4, b: T.Matrix4) {
  for (let i = 0; i < 16; i += 4) {
    if (Math.abs(a.elements[i] - b.elements[i]) > .002 ||
        Math.abs(a.elements[i + 1] - b.elements[i + 1]) > .002) return true
  }
  return false
}

// One small, padded silhouette per wearer. Keeping the tiles independent
// prevents light from jumping between players as their heads overlap.
export function headHalos(scene: T.Scene) {
  const tile = 128
  const mask = new T.WebGLRenderTarget(tile * roomSize, tile, {
    format: T.RedFormat, depthBuffer: false, generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const silhouettes = new T.Scene()
  silhouettes.matrixWorldAutoUpdate = false
  const ink = new T.MeshBasicMaterial({ depthTest: false, depthWrite: false })
  const lens = new T.OrthographicCamera(0, 2 * roomSize, 1, -1, 0, 4)
  const parts: T.Mesh[] = []
  const { tint, strength, spread } = night.headGlow
  const light = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    // Screen blending rolls off on already bright surfaces.
    blending: T.CustomBlending, blendSrc: T.OneMinusDstColorFactor, blendDst: T.OneFactor,
    uniforms: {
      mask: { value: mask.texture },
      tint: { value: new T.Color(tint) },
      strength: { value: strength },
      spread: { value: spread },
    },
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord = vec2((float(gl_InstanceID) + uv.x) / ${roomSize}.0, uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D mask;
      uniform vec3 tint;
      uniform float strength, spread;
      varying vec2 coord;
      // Two soft falloffs sampled from the silhouette's own mip chain.
      float blur(float level) {
        vec2 d = .62 * spread * exp2(level) / vec2(textureSize(mask, 0));
        return .25 * (textureLod(mask, coord + d, level).r + textureLod(mask, coord - d, level).r
                    + textureLod(mask, coord + vec2(d.x, -d.y), level).r
                    + textureLod(mask, coord - vec2(d.x, -d.y), level).r);
      }
      void main() {
        float outside = 1. - smoothstep(.34, .96, textureLod(mask, coord, 0.).r);
        float level = textureSize(mask, 0).y == 64 ? 1. : 2.;
        float light = mix(blur(level), blur(level + 1.), .6);
        float halo = outside * (1. - exp(-strength * light));
        gl_FragColor = vec4(tint, 1.);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * halo, 0.);
      }`,
  })
  const halos = new T.InstancedMesh(new T.PlaneGeometry(2, 2), light, roomSize)
  halos.instanceMatrix.setUsage(T.DynamicDrawUsage)
  halos.frustumCulled = false
  halos.renderOrder = 3
  scene.add(halos)

  const transform = new T.Matrix4(), projected = new T.Matrix4(), center = new T.Vector3()
  let previous = 0
  return (renderer: T.WebGLRenderer, camera: T.OrthographicCamera, figures: { model: Capybara }[]) => {
    const { width, height } = renderer.domElement
    const pixels = Math.max(width / (camera.right - camera.left), height / (camera.top - camera.bottom))
    const size = pixels <= 32 ? tile / 2 : tile
    let dirty = mask.height !== size
    let used = 0
    halos.count = 0
    for (const { model } of figures) {
      const hat = model.hat
      if (!model.root.visible || !hat || hat.parent !== model.pose.anchors.head) continue
      const slot = halos.count++
      // Mirror the orthographic view in local units, including the opening
      // pose and the equip animation. The quad still tests scene depth.
      transform.multiplyMatrices(camera.matrixWorldInverse, hat.matrixWorld)
      const s = transform.getMaxScaleOnAxis()
      center.set(0, .3, 0).applyMatrix4(transform)
      transform.makeScale(s, s, s).setPosition(center.x, center.y, center.z + .38 * s)
      halos.setMatrixAt(slot, transform.premultiply(camera.matrixWorld))

      transform.makeScale(1 / s, 1 / s, 1 / s)
        .setPosition(2 * slot + 1 - center.x / s, -center.y / s, -2 - center.z / s)
        .multiply(camera.matrixWorldInverse)
      for (const part of hat.children) {
        if (!(part instanceof T.Mesh)) continue
        if (!parts[used]) {
          parts[used] = new T.Mesh(part.geometry, ink)
          silhouettes.add(parts[used])
        }
        const proxy = parts[used++]
        proxy.visible = true
        projected.multiplyMatrices(transform, part.matrixWorld)
        if (proxy.geometry !== part.geometry || moved(projected, proxy.matrixWorld)) {
          proxy.geometry = part.geometry
          proxy.matrixWorld.copy(projected)
          dirty = true
        }
      }
    }
    halos.visible = halos.count > 0
    if (!halos.visible) return
    // Always move the billboards. Only redraw their texture when the shape changes.
    halos.instanceMatrix.needsUpdate = true
    if (!dirty && used === previous) return
    for (let i = used; i < previous; i++) parts[i].visible = false
    previous = used
    mask.setSize(size * roomSize, size)
    renderer.setRenderTarget(mask)
    renderer.render(silhouettes, lens)
    renderer.setRenderTarget(null)
  }
}
