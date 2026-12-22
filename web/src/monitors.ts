import * as T from 'three';

// Virtual door cameras sit outside the car, sometimes behind a shelter.
// The driver's eyes and the physical mirror still see all platform furniture.
export const furnitureLayer=1;
export function platformFurniture(root:T.Object3D){
  root.traverse(child=>child.layers.set(furnitureLayer));
}

// Virtual platform views. Anchor each lens to its own articulated section.
export function platformCamera(camera:T.PerspectiveCamera,car:T.Object3D,index:number){
  camera.position.set(index===1?4.7:6.3,index===1?3.7:4.7,index===0?-.3:0)
    .applyQuaternion(car.quaternion).add(car.position);
  camera.quaternion.copy(car.quaternion);
  camera.rotateY(Math.PI/2);
  camera.rotateX(-.67);
}

export class DoorMonitors {
  private lens=new T.PerspectiveCamera(65,1.6,2.1,14);
  private target=new T.WebGLRenderTarget(960,200);
  private screen=new T.Scene();
  private flat=new T.OrthographicCamera(-1,1,1,-1,0,2);
  private viewport=new T.Vector4();
  private last=-Infinity;
  private panel:HTMLElement;
  constructor(panel:HTMLElement){
    this.panel=panel;
    this.target.scissorTest=true;
    const material=new T.MeshBasicMaterial({map:this.target.texture,depthTest:false,depthWrite:false});
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);
    quad.position.z=-1;
    this.screen.add(quad);
  }
  capture(renderer:T.WebGLRenderer,scene:T.Scene,cars:T.Object3D[],clock:number,active:boolean){
    if(this.panel.hidden===active)this.panel.hidden=!active;
    if(!active){this.last=-Infinity;return}
    if(clock>=this.last&&clock-this.last<.1)return;
    const old=renderer.getRenderTarget();
    try{
      for(let i=0;i<3;i++){
        platformCamera(this.lens,cars[i],i);
        this.target.viewport.set(i*320,0,320,200);
        this.target.scissor.copy(this.target.viewport);
        renderer.setRenderTarget(this.target);
        renderer.render(scene,this.lens);
      }
      this.last=clock;
    }finally{renderer.setRenderTarget(old)}
  }
  draw(renderer:T.WebGLRenderer){
    if(this.panel.hidden)return;
    const {left,bottom,width,height}=this.panel.getBoundingClientRect();
    const clear=renderer.autoClear;
    renderer.getViewport(this.viewport);
    try{
      renderer.autoClear=false;
      renderer.setViewport(left,innerHeight-bottom,width,height);
      renderer.render(this.screen,this.flat);
    }finally{
      renderer.autoClear=clear;
      renderer.setViewport(this.viewport);
    }
  }
}
