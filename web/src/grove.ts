import * as T from 'three';
import type {Pack} from './scene';
import type {Timetable} from './traffic';

export function grove(pack:Pack,traffic:Timetable,ground:(x:number,y:number)=>number){
  const root=new T.Group();
  const rails=pack.path.map(p=>[p.x,p.y]).concat(traffic.path.map(([,x,,s])=>[x,-s]));
  for(const [cx,cy] of [[316797,6396386],[317897,6397336],[319200,6399150]]){
    const avenue=cx===319200;
    const local=(x:number,y:number)=>Math.hypot(x+pack.projection.origin_easting-cx,y+pack.projection.origin_northing-cy)<(avenue?500:260);
    const track=rails.filter(([x,y])=>local(x,y));
    const trees=pack.trees?.filter(([x,y])=>local(x,y)&&track.every(([u,v])=>(x-u)**2+(y-v)**2>(avenue?16:65)));
    if(!trees?.length)continue;
    const trunks=new T.InstancedMesh(new T.CylinderGeometry(avenue?.22:.13,avenue?.34:.21,avenue?8:5,6),new T.MeshStandardMaterial({color:0x695646}),trees.length);
    const leaves=new T.InstancedMesh(new T.IcosahedronGeometry(1,avenue?1:0),new T.MeshStandardMaterial({flatShading:true}),trees.length);
    const obj=new T.Object3D();
    trees.forEach(([x,y,seed],i)=>{
      const h=ground(x,y);
      const radius=avenue?3.5+seed%19*.1:1.6+seed%19*.085;
      obj.position.set(x,h+(avenue?3.5:1.85),-y);
      obj.rotation.y=seed;
      obj.scale.setScalar(1);
      obj.updateMatrix();
      trunks.setMatrixAt(i,obj.matrix);
      obj.position.y=h+(avenue?5+radius*1.35:3+radius);
      obj.scale.set(radius,radius*1.35,radius);
      obj.updateMatrix();
      leaves.setMatrixAt(i,obj.matrix);
      leaves.setColorAt(i,new T.Color([0x516b41,0x597847,0x718c50,0x44654b][seed%4]));
    });
    root.add(trunks,leaves);
  }
  return root;
}
