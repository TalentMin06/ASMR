import * as T from 'three'
import { roomSize } from '../../shared/world'

// All actors share one rig layout. Reuse the same GPU buffers for corresponding
// bones across the room. Transparent effects stay independent for depth sorting.
export class Instances {
  parts = new Map<string, T.InstancedMesh>()
  scene: T.Scene
  constructor(scene: T.Scene) {
    this.scene = scene
  }
  begin() {
    for (const m of this.parts.values()) m.count = 0
  }
  add(root: T.Object3D) {
    root.updateMatrixWorld()
    root.traverseVisible((o) => {
      if (!(o instanceof T.Mesh) || o.material.transparent) return
      const key = o.geometry.uuid + o.material.uuid
      let m = this.parts.get(key)
      if (!m) {
        m = new T.InstancedMesh(o.geometry, o.material, roomSize * 4)
        m.frustumCulled = false
        m.instanceMatrix.setUsage(T.DynamicDrawUsage)
        this.parts.set(key, m)
        this.scene.add(m)
      }
      o.layers.set(1)
      m.setMatrixAt(m.count++, o.matrixWorld)
      m.instanceMatrix.needsUpdate = true
    })
  }
}
