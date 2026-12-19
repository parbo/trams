import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Keep the mapped waterline, then lay out deck equipment in ship coordinates.
export function vessel(ring:number[][],id:string,houseboat:boolean){
  const points=ring.map(([x,y])=>new T.Vector2(x,y));
  let a=points[0],b=a;
  for(const p of points)for(const q of points)
    if(p.distanceToSquared(q)>a.distanceToSquared(b)){a=p;b=q}
  const length=a.distanceTo(b);
  const centre=a.clone().lerp(b,.5);
  const heading=Math.atan2(b.y-a.y,b.x-a.x);
  const polygon=points.map(p=>p.sub(centre).rotateAround(new T.Vector2(),-heading));
  const beam=new T.Box2().setFromPoints(polygon).getSize(new T.Vector2()).y;
  const viking=id==='way/108655115',liner=id==='way/108654587';
  const deck=viking?5:liner?3.8:houseboat?.65:Math.min(length*.063,3);
  const parts:T.BufferGeometry[]=[];
  const white=0xefe9dc,navy=0x1d3440,red=0xa63829,wood=0xb59261;
  function add(geometry:T.BufferGeometry,color:number){
    const g=geometry.index?geometry.toNonIndexed():geometry;
    const tint=new T.Color(color);
    const rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)tint.toArray(rgb,i);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(g);
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,color:number){
    add(new T.BoxGeometry(w,h,d).translate(x,y,z),color);
  }
  function spar(start:number[],end:number[],r:number,color:number){
    const a=new T.Vector3(...start),b=new T.Vector3(...end);
    const dir=b.clone().sub(a);
    const g=new T.CylinderGeometry(r,r,dir.length(),6);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
    const mid=a.lerp(b,.5);
    add(g.translate(mid.x,mid.y,mid.z),color);
  }
  const shape=new T.Shape(polygon);
  function hull(low:number,top:number,color:number){
    add(new T.ExtrudeGeometry(shape,{depth:top-low,bevelEnabled:false})
      .rotateX(-Math.PI/2).translate(0,low,0),color);
  }
  hull(-1,deck*.18,red);
  hull(deck*.18,deck-.12,viking?white:navy);
  hull(deck-.12,deck,wood);
  if(viking){
    for(const x of [-.31,-.09,.13,.34]){
      const mast=x*length,h=x>.3?32:47;
      spar([mast,deck,0],[mast,h,0],.25,wood);
      for(const side of [-1,1]){
        spar([mast,deck,side*5],[mast,h*.83,0],.047,navy);
        spar([mast+side*13,deck,0],[mast,h,0],.052,navy);
      }
      if(x<.3)for(let i=0;i<5;i++){
        const z=13-i*1.7,y=17+6*i;
        spar([mast,y,-z],[mast,y,z],.18,wood);
      }
      box(mast,deck+.85,0,9,1.7,6,white);
    }
    spar([-length*.4,deck,0],[-length*.65,10,0],.26,wood);
  }else{
    const levels=liner?4:houseboat?1:2;
    for(let i=0;i<levels;i++){
      const w=length*(liner?.71-i*.062:houseboat?.69:.36-i*.09);
      const d=beam*(houseboat?.57:.64),y=deck+i*2.7;
      box(0,y+.61,0,w,1.22,d,white);
      box(0,y+1.76,0,w-.12,1.08,d-.12,navy);
      box(0,y+2.5,0,w+.12,.4,d+.12,white);
      for(let x=-w/2;x<=w/2;x+=2.2)box(x,y+1.76,0,.15,1.09,d,white);
    }
    if(!houseboat){
      box(-length*.1,deck+levels*2.7+1.64,0,2.1,3.3,1.6,red);
      spar([0,deck,0],[0,deck+levels*2.7+5,0],.11,navy);
    }
  }
  const model=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true}));
  model.position.set(centre.x,0,-centre.y);
  model.rotation.y=heading;
  return model;
}
