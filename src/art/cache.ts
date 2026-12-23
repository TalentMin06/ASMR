import * as T from 'three'
import { night } from './night'

// The projection never rotates. Keep the entire architectural pass (including
// its depth) in GPU memory, so panning is just selecting a different crop.
export class Architecture {
  target = new T.WebGLRenderTarget(1, 1, { depthTexture: new T.DepthTexture(1, 1), samples: 2 })
  shaded = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  uniforms = {
    colorMap: { value: this.target.texture },
    zMap: { value: this.target.depthTexture },
    crop: { value: new T.Vector2(1, 0) },
  }
  scene = new T.Scene()
  bakePass = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: {
        ...this.uniforms,
        bounce: { value: new T.Color(night.shadow.bounce) },
        contact: { value: night.shadow.occlusion },
      },
      vertexShader: `
    varying vec2 coord;
    uniform vec2 crop;
    void main(){
      coord=vec2(uv.x*crop.x+crop.y,uv.y);
      gl_Position=vec4(position.xy,0.,1.);
    }`,
      fragmentShader: `
    uniform sampler2D colorMap,zMap;
    uniform vec3 bounce;
    uniform float contact;
    varying vec2 coord;
    void main(){
      vec4 col=texture2D(colorMap,coord);
      float z=texture2D(zMap,coord).r;

      if(z>.999 && col.a<.001)discard;
      vec2 field=vec2(22.4,12.7);
      float ao=0.;
      float angle=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*6.28;
      for(int i=0;i<16;i++){
        float r=.024+float(i)*.019;
        float dz=(z-texture2D(zMap,coord+vec2(cos(angle),sin(angle))*r/field).r)*90.;
        ao+=smoothstep(.024,.27,dz-r*1.45)*(1.-smoothstep(.45,1.74,dz));
        angle+=2.4;
      }
      // Only opaque indoor surfaces receive sky bounce. The window pass
      // samples the original additive lamp spill at clear depth.
      if(z<.999){
        float luma=dot(col.rgb,vec3(.213,.715,.072));
        float shade=1.-smoothstep(.02,.31,luma);
        col.rgb+=bounce*shade*.64;
        col.rgb*=exp(-vec3(1.1,1.,.78)*ao*contact);
      }else{
        col.rgb*=exp(-vec3(.12,.149,.168)*ao);
      }
      gl_FragColor=col;

    }`,
    }),
  )
  screen = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { ...this.uniforms, colorMap: { value: this.shaded.texture } },
      vertexShader: this.bakePass.material.vertexShader,
      fragmentShader: `
     uniform sampler2D colorMap,zMap;
     varying vec2 coord;
     void main(){
       gl_FragColor=texture2D(colorMap,coord);
       gl_FragDepth=texture2D(zMap,coord).r;
       #include <colorspace_fragment>
     }`,
    }),
  )
  constructor(root: T.Object3D, scene: T.Scene) {
    this.scene.add(root)
    for (const obj of scene.children) if (obj instanceof T.Light) this.scene.add(obj.clone())
    this.bakePass.frustumCulled = false
    this.screen.frustumCulled = false
    this.screen.renderOrder = -10
    scene.add(this.screen)
  }
  bake(renderer: T.WebGLRenderer, camera: T.OrthographicCamera, quality: boolean) {
    const cam = camera.clone()
    cam.position.x = 0
    cam.left = -11.2
    cam.right = 11.2
    cam.updateProjectionMatrix()
    const { width, height } = renderer.domElement
    if (quality && camera.right === cam.right) {
      // With the entire room visible, match both pixel axes to avoid a second
      // resample. Bound the multisampled color + depth pass on very large screens.
      const scale = Math.min(1, Math.sqrt((2560 * 1600) / (width * height)))
      this.target.setSize(Math.round(width * scale), Math.round(height * scale))
    } else {
      const size = Math.round(Math.min(quality ? 2296 : 1312, (width * 22.4) / (camera.right * 2)))
      this.target.setSize(size, Math.round((size * 12.7) / 22.4))
    }
    this.target.samples = quality ? 2 : 0
    renderer.setRenderTarget(this.target)
    renderer.render(this.scene, cam)
    this.shaded.setSize(this.target.width, this.target.height)
    const saved = this.uniforms.crop.value.clone()
    this.uniforms.crop.value.set(1, 0)
    renderer.setRenderTarget(this.shaded)
    renderer.render(this.bakePass, cam)
    this.uniforms.crop.value.copy(saved)
    renderer.setRenderTarget(null)
  }
  pan(width: number, x: number) {
    this.uniforms.crop.value.set(width / 22.4, 0.5 + (x - width / 2) / 22.4)
  }
}
