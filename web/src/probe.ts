import * as T from 'three';
import {furnitureLayer} from './monitors.ts';

// Capture one cube face per frame. Never sample the target being written.
// A completed cube remains in use until all six new faces are ready.
export class StreetProbe {
  private make(){
    return new T.WebGLCubeRenderTarget(128,{type:T.HalfFloatType,
      generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  }
  private read=this.make();
  private write=this.make();
  private previous=this.make();
  private camera=new T.CubeCamera(.35,400,this.write);
  private face=0;
  private last=-Infinity;
  readonly map={value:null as T.CubeTexture|null};
  readonly history={value:null as T.CubeTexture|null};
  readonly oldCentre={value:new T.Vector3()};
  readonly mix={value:1};
  readonly centre={value:new T.Vector3()};
  readonly enabled={value:false};
  constructor(){
    this.camera.coordinateSystem=T.WebGLCoordinateSystem;
    this.camera.updateCoordinateSystem();
    this.camera.layers.enable(furnitureLayer);
  }
  reset(){
    this.face=0;
    this.last=-Infinity;
    this.enabled.value=false;
    this.map.value=null;
    this.history.value=null;
    this.mix.value=1;
  }
  update(renderer:T.WebGLRenderer,scene:T.Scene,front:T.Vector3,vehicle:T.Group,
         cab:T.Group,clock:number,active:boolean){
    if(!active){this.reset();return}
    // At most six frames elapse in the blend. The oldest target can then
    // be recycled without ever sampling an incomplete cube.
    this.mix.value=Math.min(1,this.mix.value+1/6);
    if(this.face===0){
      const p=this.camera.position;
      const travel=(p.x-front.x)**2+(p.y-front.y-2.35)**2+(p.z-front.z)**2;
      if(clock>=this.last&&clock-this.last<1&&travel<.64)return;
      this.camera.position.copy(front);
      this.camera.position.y+=2.35;
      this.camera.updateMatrixWorld();
    }
    const showVehicle=vehicle.visible,showCab=cab.visible;
    vehicle.visible=cab.visible=false;
    this.write.texture.generateMipmaps=this.face===5;
    try{
      renderer.setRenderTarget(this.write,this.face);
      renderer.render(scene,this.camera.children[this.face] as T.Camera);
    }finally{
      renderer.setRenderTarget(null);
      vehicle.visible=showVehicle;
      cab.visible=showCab;
    }
    if(++this.face===6){
      this.face=0;
      this.last=clock;
      [this.previous,this.read,this.write]=[this.read,this.write,this.previous];
      this.history.value=this.map.value??this.read.texture;
      this.oldCentre.value.copy(this.enabled.value?this.centre.value:this.camera.position);
      this.mix.value=this.enabled.value?0:1;
      this.map.value=this.read.texture;
      this.centre.value.copy(this.camera.position);
      this.enabled.value=true;
    }
  }
}
