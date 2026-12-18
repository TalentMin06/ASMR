import * as T from 'three'
import { roomSize } from '../../shared/world'

function reset(m: T.InstancedMesh) {
  m.count = 0
  m.visible = false
}

// Reuse GPU buffers for matching rig parts and floating fruit across the room.
// Transparent effects stay independent for depth sorting.
export class Instances {
  parts = new Map<string, T.InstancedMesh>()
  private batches = new WeakMap<T.Object3D, T.InstancedMesh>()
  private frustum = new T.Frustum()
  private projection = new T.Matrix4()
  scene: T.Scene
  constructor(scene: T.Scene) {
    this.scene = scene
  }
  // Resolve materials once on join/equip, including initially hidden eye poses.
  prepare(root: T.Object3D) {
    root.traverse((o) => {
      if (!(o instanceof T.Mesh) || o.material.transparent) return
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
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
      this.batches.set(o, m)
    })
  }
  begin(camera: T.Camera) {
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.projection)
    this.parts.forEach(reset)
  }
  private write = (o: T.Object3D) => {
    const m = this.batches.get(o)
    if (!m || !this.frustum.intersectsObject(o)) return
    if (!m.count) {
      m.visible = true
      m.instanceMatrix.needsUpdate = true
    }
    m.setMatrixAt(m.count++, o.matrixWorld)
  }
  add(root: T.Object3D) {
    root.updateMatrixWorld()
    root.traverseVisible(this.write)
  }
}
