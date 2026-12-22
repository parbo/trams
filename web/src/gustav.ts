import * as T from 'three';
import {Parts} from './landmarkParts.ts';
import type {Pack} from './scene';

// OSM node 482738317 and the long southern edge of relation 12798352.
export function gustavSquare(ring:number[][],origin:Pack['projection']){
  const p=new Parts(),box=p.box.bind(p);
  const x=319285.653-origin.origin_easting,z=origin.origin_northing-6400148.593;
  const yaw=Math.atan2(20,81),c=Math.cos(yaw),s=Math.sin(yaw);
  const local=ring.map(([a,b])=>new T.Vector2((a-x)*c+(b+z)*s,(b+z)*c-(a-x)*s));
  const stone=0x9d8b7d,patina=0x89a59b,bronze=0x33564c,iron=0x263839;
  p.add(0x9c8175,new T.ExtrudeGeometry(new T.Shape(local),{depth:1.55,bevelEnabled:false})
    .rotateX(-Math.PI/2),0,-1.55,0);
  for(let i=-4;i<=4;i++)box(0xb7ada0,i*9,.01,0,.33,.02,59);
  for(let i=-3;i<=3;i++)box(0xb7ada0,0,.012,i*9,78,.026,.33);
  const rod=(color:number,a:number[],b:number[],radius:number,end=radius)=>{
    const from=new T.Vector3(...a),to=new T.Vector3(...b),dir=to.clone().sub(from);
    const g=new T.CylinderGeometry(end,radius,dir.length(),10);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
    const mid=from.lerp(to,.5);
    p.add(color,g,mid.x,mid.y,mid.z);
  };
  for(let i=0;i<4;i++)box(stone,0,.17+i*.33,0,5.6-i*.78,.34,5.6-i*.78);
  box(patina,0,2.52,0,1.77,2.43,1.77);
  for(const y of [1.46,1.73,3.38,3.67])box(patina,0,y,0,2.05,.17,2.05);
  box(bronze,0,3.83,0,1.94,.18,1.94);
  // Boots, flared coat, swept cape, sash and broad-brimmed hat.
  for(const side of [-1,1]){
    rod(bronze,[side*.39,4,side*.12],[side*.21,5.09,0],.115,.2);
    box(bronze,side*.39,4,side*.12+.09,.29,.2,.44);
    rod(bronze,[side*.36,4.35,side*.08],[side*.33,4.5,side*.07],.14,.2);
  }
  p.add(bronze,new T.CylinderGeometry(.33,.56,.67,12).scale(1,1,.76),0,5.14,0);
  p.add(bronze,new T.SphereGeometry(1,14,10).scale(.46,.51,.32),0,5.66,0);
  p.add(0x29473e,new T.CylinderGeometry(.36,.77,1.63,12).scale(1,1,.38)
    .rotateZ(-.23),-.23,5.13,-.29);
  rod(0x57776a,[-.34,5.94,.18],[.3,5.36,.27],.055);
  p.add(bronze,new T.SphereGeometry(.24,14,10).scale(1,1.23,1),0,6.25,0);
  p.add(bronze,new T.ConeGeometry(.14,.28,9).rotateZ(Math.PI),0,6.1,.17);
  p.add(bronze,new T.CylinderGeometry(.43,.43,.07,18).rotateZ(.16),0,6.44,0);
  p.add(bronze,new T.CylinderGeometry(.23,.27,.25,14),0,6.55,0);
  rod(bronze,[-.34,5.91,0],[-.65,5.5,.18],.17,.13);
  rod(bronze,[-.65,5.5,.18],[-.98,5.16,.52],.13,.09);
  rod(bronze,[-.98,5.16,.52],[-1.09,4.99,.64],.075,.028);
  rod(bronze,[.35,5.92,0],[.62,5.57,-.04],.17,.13);
  rod(bronze,[.62,5.57,-.04],[.45,5.34,.19],.13,.09);
  for(let i=0;i<12;i++){
    const at=(t:number,y:number)=>[6*Math.sin(t*Math.PI/6),y,6*Math.cos(t*Math.PI/6)];
    rod(iron,at(i,0),at(i,.95),.15,.075);
    for(let j=0;j<6;j++){
      const link=(v:number)=>at(i+v/6,.39+.045*(v-3)**2);
      rod(iron,link(j),link(j+1),.027);
    }
  }
  for(const u of [-8,8])for(const v of [-5,5]){
    rod(iron,[u,0,v],[u,1.3,v],.34,.2);
    rod(iron,[u,1,v],[u,4.6,v],.14,.085);
    p.add(0xead8ac,new T.CylinderGeometry(.3,.18,.72,6),u,4.9,v);
    p.add(iron,new T.ConeGeometry(.39,.48,6),u,5.49,v);
  }
  const mesh=p.mesh('Gustav Adolfs torg');
  mesh.position.set(x,2.99,z);
  mesh.rotation.y=yaw;
  return mesh;
}
