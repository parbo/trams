import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

type Sample=(distance:number)=>T.Vector3;
const up=new T.Vector3(0,1,0);
const rotation=new T.Matrix4();

export function trackOrientation(target:T.Quaternion,front:T.Vector3,rear:T.Vector3){
  // The model faces -Z. Constrain roll even when a slope points almost due south.
  target.setFromRotationMatrix(rotation.lookAt(rear,front,up));
}
const axles=[4,13.03,17.63,26.66];
// Rail distance alone determines the pose. The middle car rides on two
// trailers. Each end car pivots on its motor bogie towards the shared hinge.
export function placeCars(bodies:T.Object3D[],front:number,at:Sample){
  const bogies=axles.map(offset=>at(front-offset));
  const centre=bodies[1];
  centre.position.lerpVectors(bogies[1],bogies[2],.5);
  trackOrientation(centre.quaternion,bogies[1],bogies[2]);
  const hinges=[1,-1].map((sign,i)=>{
    const hinge=new T.Vector3(0,0,-sign*4.33).applyQuaternion(centre.quaternion).add(centre.position);
    const body=bodies[i*2],pivot=bogies[i*3];
    trackOrientation(body.quaternion,i?hinge:pivot,i?pivot:hinge);
    body.position.set(0,0,sign*1.5).applyQuaternion(body.quaternion).add(pivot);
    return hinge;
  });
  return {bogies,hinges};
}
let model:Promise<T.Group>|undefined;

export class Vehicle {
  root=new T.Group();
  private bodies:T.Object3D[]=[];
  private joints:T.Object3D[]=[];
  private wheels:T.Object3D[]=[];
  private leaves:T.Object3D[]=[];
  private canvas=document.createElement('canvas');
  private texture=new T.CanvasTexture(this.canvas);

  async build(interior?:(room:T.Object3D,handle:T.Object3D)=>void){
    const scene=await (model??=new GLTFLoader().loadAsync('/models/line2.glb').then(g=>g.scene));
    function part(name:string){
      const object=scene.getObjectByName(name);
      if(!object)throw Error('Missing tram part '+name);
      return object.clone();
    }
    this.bodies=['Front','Centre','Rear'].map(part);
    if(interior)interior(part('Cab'),part('TractionHandle'));
    this.joints=['Bellows','Bellows'].map(part);
    this.wheels=['Motor','Trailer','Trailer','Motor'].map(part);
    // The scene watches additions immediately, so tag shared materials first.
    for(const body of this.bodies)body.traverse(object=>{
      if(object instanceof T.Mesh&&['light','red','glass','sky'].includes(object.material.name)){
        object.material.userData.tramLamp=true;
      }
    });
    this.root.add(...this.bodies,...this.joints,...this.wheels);
    // The exported node carries the slide direction. Its material meshes share its prefix.
    this.root.traverse(object=>{
      if(Math.abs(object.userData.slide)===1)this.leaves.push(object);
    });
    if(this.leaves.length!==10)throw Error('Expected five pairs of sliding doors');
    this.canvas.width=512;
    this.canvas.height=96;
    this.texture.colorSpace=T.SRGBColorSpace;
    const material=new T.MeshBasicMaterial({map:this.texture});
    for(const end of [-1,1]){
      const display=new T.Mesh(new T.PlaneGeometry(2.06,.39),material);
      display.rotation.y=end===1?Math.PI:0;
      display.position.set(0,2.77,-5.30*end);
      this.bodies[end===1?0:2].add(display);
    }
    const side=new T.Mesh(new T.PlaneGeometry(1.7,.32),material);
    side.rotation.y=Math.PI/2;
    side.position.set(1.35,2.64,-.25);
    this.bodies[0].add(side);
  }

  destination(name:string,line='2',colour='#ffdc48'){
    const c=this.canvas.getContext('2d')!;
    c.fillStyle='#111c21';
    c.fillRect(0,0,512,96);
    c.fillStyle=colour;
    c.fillRect(5,5,86,86);
    c.font='bold 72px system-ui';
    c.fillStyle=new T.Color(colour).getHSL({h:0,s:0,l:0}).l<.32?'#fff':'#172630';
    c.fillText(line, line.length===1?27:9,74,78);
    c.fillStyle='#ffe298';
    c.font='bold 53px system-ui';
    c.fillText(name,104,67,396);
    this.texture.needsUpdate=true;
  }

  get cars(){return this.bodies}

  pose(front:number,at:Sample,doors:string,remaining:number){
    const {bogies,hinges}=placeCars(this.bodies,front,at);
    this.joints.forEach((joint,i)=>{
      joint.position.copy(hinges[i]);
      joint.quaternion.copy(this.bodies[i].quaternion).slerp(this.bodies[i+1].quaternion,.5);
      joint.scale.z=.74+this.bodies[i].quaternion.angleTo(this.bodies[i+1].quaternion)*1.4;
    });
    this.wheels.forEach((wheel,i)=>{
      const d=front-axles[i];
      wheel.position.copy(bogies[i]);
      trackOrientation(wheel.quaternion,at(d+.9),at(d-.9));
    });
    const travel=doors==='open'?1:doors==='opening'?1-remaining/1.5:doors==='closing'?remaining/1.5:0;
    for(const leaf of this.leaves){
      leaf.position.x=.055*Math.min(1,travel*6);
      leaf.position.z=-.66*leaf.userData.slide*travel;
    }
  }
}
