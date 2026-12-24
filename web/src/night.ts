import * as T from 'three';
import {air} from './weather.ts';
import type {LampSites} from './lampSites.ts';

// One metre per texel. R stores warm lamp pools and G stores headlight beams.
// Mapping these in world space keeps the pools attached to curved road meshes.
const size=256;
const pixels=new Uint8Array(size*size*2);
const map=new T.DataTexture(pixels,size,size,T.RGFormat);
map.minFilter=map.magFilter=T.LinearFilter;
map.needsUpdate=true;
export const roadLighting={texture:{value:map},origin:{value:new T.Vector2()},level:{value:0}};

function pool(x:number,z:number,dx:number,dz:number,length:number,width:number,channel:number){
  const origin=roadLighting.origin.value;
  x-=origin.x;z-=origin.y;
  const radius=Math.ceil(Math.max(length,width));
  for(let j=Math.max(0,Math.floor(z-radius));j<Math.min(size,z+radius);j++){
    for(let i=Math.max(0,Math.floor(x-radius));i<Math.min(size,x+radius);i++){
      const u=i+.5-x,v=j+.5-z;
      const along=(u*dx+v*dz)/length,across=(v*dx-u*dz)/width;
      const falloff=1-along*along-across*across;
      if(falloff<=0)continue;
      const index=(j*size+i)*2+channel;
      pixels[index]=Math.min(255,pixels[index]+255*falloff*falloff);
    }
  }
}

export class NightLights {
  readonly root=new T.Group();
  readonly beam=new T.SpotLight(0xfff3d9,0,66,.42,.76,1.65);
  private bulb=new T.MeshBasicMaterial({color:0xffe6ac});
  private lights=new T.InstancedMesh(new T.BoxGeometry(.52,.18,.38),this.bulb,40);
  private posts=new T.InstancedMesh(new T.CylinderGeometry(.065,.11,7,6),new T.MeshStandardMaterial({color:0x43515a}),40);
  private station=-1;
  sites?:LampSites;
  private revision=-1;
  private matrix=new T.Matrix4();
  private forward=new T.Vector3();
  private point=new T.Vector3();
  private lamps:T.Vector3[]=[];
  constructor(){
    this.root.add(this.posts,this.lights,this.beam,this.beam.target);
    this.posts.frustumCulled=this.lights.frustumCulled=false;
  }
  reset(){this.station=-1;this.sites=undefined}
  update(distance:number,length:number,at:(d:number)=>T.Vector3,front:T.Vector3,
         heading:T.Vector3,cars:T.InstancedMesh,traffic:T.Object3D[],
         ground?:(x:number,y:number)=>number){
    const level=roadLighting.level.value=Math.max(air.darkness.value,air.wetness.value*.38);
    this.beam.visible=level>0;
    const station=Math.floor(distance/32);
    if(this.station!==station||this.revision!==(this.sites?.revision??0)){
      this.revision=this.sites?.revision??0;
      this.station=station;
      this.lamps.length=0;
      for(let i=Math.max(0,station-10);i<=station+11&&i*32<length;i++){
        const d=i*32;
        const p=this.sites?.pick(at,d,i%2?1:-1,length);
        if(p)this.lamps.push(p);
      }
      // Fill gaps along the boarding edge without planting posts on the platform.
      for(const stop of this.sites?.stops??[]){
        if(Math.abs(stop-station*32)>288)continue;
        for(const offset of [-22,-5]){
          const d=stop+offset;
          const p=this.sites!.pick(at,d,1,length);
          if(!p||this.lamps.length>=this.posts.instanceMatrix.count)continue;
          if(!this.lamps.some(q=>q.distanceToSquared(p)<64))this.lamps.push(p);
        }
      }
      for(const [n,p] of this.lamps.entries()){
        // Extend stems below the rail level on sloping verges. A larger
        // drop indicates a deck above terrain, so seat it on the deck.
        const drop=p.y-(ground?.(p.x,-p.z)??p.y);
        const extension=drop>2.5?.38:Math.max(0,drop);
        this.matrix.makeScale(1,1+extension/7,1).setPosition(p.x,p.y+3.36-extension/2,p.z);
        this.posts.setMatrixAt(n,this.matrix);
        this.lights.setMatrixAt(n,this.matrix.makeTranslation(p.x,p.y+6.94,p.z));
      }
      this.lights.count=this.posts.count=this.lamps.length;
      this.lights.instanceMatrix.needsUpdate=this.posts.instanceMatrix.needsUpdate=true;
    }
    if(!level){this.bulb.color.setHex(0x899192);return}
    this.bulb.color.setRGB(6*level,4.2*level,2.1*level);
    this.beam.intensity=level*460;
    this.beam.position.copy(front).addScaledVector(heading,.15);
    this.beam.position.y+=1.02;
    this.beam.target.position.copy(front).addScaledVector(heading,16);
    roadLighting.origin.value.set(Math.floor(front.x)-128,Math.floor(front.z)-128);
    pixels.fill(0);
    for(const p of this.lamps)pool(p.x,p.z,1,0,18,18,0);
    for(let i=0;i<cars.count;i++){
      cars.getMatrixAt(i,this.matrix);
      const e=this.matrix.elements;
      pool(e[12]-e[8]*10,e[14]-e[10]*10,-e[8],-e[10],9,4,1);
    }
    for(const body of traffic){
      this.forward.set(0,0,-1).applyQuaternion(body.quaternion);
      this.point.copy(body.position).addScaledVector(this.forward,18);
      pool(this.point.x,this.point.z,this.forward.x,this.forward.z,13,5,1);
    }
    map.needsUpdate=true;
  }
}
