import type {World} from './scene';
import {platformFurniture} from './monitors.ts';
import * as T from 'three';

// Keep the bench front behind the walking lane, including on curved stops.
export function platformSetback(centre:T.Vector3,back:T.Vector3,length:number,depth:number,
  stops:{distance_m:number}[],at:(d:number)=>T.Vector3){
  let setback:number|undefined;
  for(const stop of stops){
    if(at(stop.distance_m).distanceTo(centre)>length/2+65)continue;
    for(let i=-30;i<=4;i++){
      const d=stop.distance_m+i;
      const delta=centre.clone().sub(at(d));
      const right=at(d+1).sub(at(d-1)).cross(new T.Vector3(0,1,0)).normalize();
      const across=delta.dot(back);
      if(right.dot(back)<.7||across<0||across>6+depth/2||
        Math.abs(delta.x*back.z-delta.z*back.x)>length/2+1)continue;
      setback=Math.max(setback??0,4.55+.52-depth*.39-across);
    }
  }
  return setback;
}

// Keep the mapped roof continuous. Leave a passage between seating areas.
export function shelterFrame(length:number,depth:number,height:number,cantilever=false){
  const frame=new T.Group();
  const count=Math.max(1,Math.ceil(length/7));
  const pitch=length/count;
  const width=count===1?pitch*.9:pitch-1.4;
  const seat=Math.min(2.6,width*.67);
  const parts:{matrix:T.Matrix4;color:string}[]=[];
  const box=(w:number,h:number,d:number,x:number,y:number,z:number,color='#254852')=>
    parts.push({matrix:new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z),color});
  const glass=new T.InstancedMesh(new T.BoxGeometry(width,height-.28,.024),
    new T.MeshStandardMaterial({color:'#94c9d5',transparent:true,opacity:.33,depthWrite:false}),count);
  for(let i=0;i<count;i++){
    const centre=(i+.5)*pitch-length/2;
    for(const sign of [-1,1]){
      const end=centre+sign*width/2;
      box(.065,height,.065,end,height/2,0);
      if(cantilever)box(.09,.12,depth*.76,end,height-.06,-depth*.36);
      else box(.065,height,.065,end,height/2,-depth*.69);
      box(.095,.46,.31,centre+sign*seat*.36,.23,-.31);
    }
    box(.065,height,.065,centre,height/2,0);
    box(width,.055,.04,centre,1.37,0,'#e1e9e7');
    box(seat,.10,.41,centre,.47,-.31,'#af784d');
    glass.setMatrixAt(i,new T.Matrix4().makeTranslation(centre,height/2+.045,0));
  }
  const solid=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.85}),parts.length);
  parts.forEach(({matrix,color},i)=>{
    solid.setMatrixAt(i,matrix);
    solid.setColorAt(i,new T.Color(color));
  });
  frame.add(solid,glass);
  return frame;
}

export function mappedShelter(ring:number[][],shape:T.Shape,world:Pick<World,'pack'|'at'|'ground'>,heightTag?:string){
  const group=new T.Group(),up=new T.Vector3(0,1,0);
  const pts=ring.map(([x,y])=>new T.Vector3(x,0,-y));
  const centre=new T.Box3().setFromPoints(pts).getCenter(new T.Vector3());
  const rail=world.pack.path.reduce((best,p)=>
    Math.hypot(p.x-centre.x,p.y+centre.z)<Math.hypot(best.x-centre.x,best.y+centre.z)?p:best);
  const close=Math.hypot(rail.x-centre.x,rail.y+centre.z)<10;
  group.position.y=close?rail.z+.18:world.ground(centre.x,-centre.z);
  const roof=new T.ExtrudeGeometry(shape,{depth:.13,bevelEnabled:false});
  roof.rotateX(-Math.PI/2);
  const canopy=new T.Mesh(roof,new T.MeshStandardMaterial({color:'#285563'}));
  const height=Number(heightTag);
  canopy.position.y=height>=2.4&&height<=6?height-.13:2.43;
  group.add(canopy);
  const edges=pts.slice(1).map((b,i)=>b.clone().sub(pts[i]));
  const axis=edges.reduce((a,b)=>a.lengthSq()>b.lengthSq()?a:b).normalize();
  const back=axis.clone().cross(up);
  if(back.dot(centre.clone().sub(new T.Vector3(rail.x,0,-rail.y)))<0)back.negate();
  const length=Math.max(...pts.map(p=>p.clone().sub(centre).dot(axis)))*2;
  const depth=Math.max(...pts.map(p=>p.clone().sub(centre).dot(back)))*2;
  const setback=platformSetback(centre,back,length,depth,world.pack.stops,d=>world.at(d));
  if(setback)group.position.addScaledVector(back,setback);
  const frame=shelterFrame(length,depth,canopy.position.y,setback!==undefined);
  frame.position.copy(centre).addScaledVector(back,depth*.39);
  frame.rotation.y=Math.atan2(back.x,back.z);
  group.add(frame);
  platformFurniture(group);
  return group;
}
