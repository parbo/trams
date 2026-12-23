import * as T from 'three';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {furnitureLayer} from './monitors.ts';

// Every mapped water polygon shares the same zero-height plane. Share a
// single clipped, mirrored scene capture across all visible river cells.
export class RiverReflection {
  private mirror=new Reflector(new T.PlaneGeometry(1,1),{
    textureWidth:640,textureHeight:360,multisample:0,clipBias:.0003,
  });
  private last=-Infinity;
  private seen=false;
  constructor(){
    this.mirror.rotation.x=-Math.PI/2;
    this.mirror.updateMatrixWorld();
    this.mirror.camera.layers.enable(furnitureLayer);
  }
  observe(mesh:T.Mesh,camera:T.Camera){
    mesh.onBeforeRender=(_r,_s,view)=>{if(view===camera)this.seen=true};
  }
  capture(r:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,
          water:T.ShaderMaterial,cab:T.Group,clock:number,enabled:boolean){
    const uniforms=water.uniforms;
    uniforms.hasRiver.value=false;
    const visible=this.seen;
    this.seen=false;
    if(!enabled||!visible||camera.position.y<.2){
      this.last=-Infinity;
      return;
    }
    const mirror=this.mirror;
    if(clock<this.last||clock-this.last>=1/20){
      const inCab=cab.visible;
      water.visible=false;
      cab.visible=false;
      camera.updateMatrixWorld();
      try{
        mirror.onBeforeRender(r,scene,camera,mirror.geometry,mirror.material as T.Material,null!);
        this.last=clock;
      }finally{
        cab.visible=inCab;
        water.visible=true;
      }
    }
    uniforms.hasRiver.value=true;
    uniforms.riverMap.value=mirror.getRenderTarget().texture;
    uniforms.riverMatrix.value.copy((mirror.material as T.ShaderMaterial).uniforms.textureMatrix.value)
      .multiply(new T.Matrix4().copy(mirror.matrixWorld).invert());
  }
}
