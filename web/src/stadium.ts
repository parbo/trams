import * as T from 'three';
import {Parts} from './landmarkParts.ts';
import type {Pack} from './scene';

export const stadiumWays=new Set(['180735448','180735450','624228127','624228128',
  '624228129','180735458'].map(id=>'way/'+id));
export const arenaSite={east:317512.99,north:6396954.96,level:18.86,yaw:-.027};

export function stadium(origin:Pack['projection']){
  const p=new Parts(),box=p.box.bind(p);
  const white=0xece7d7,blue=0x28435a,roof=0x40484c,stone=0xafafa5;
  // Two 84.39 m straights and semicircles, eight 1.22 m lanes.
  const half=42.195;
  function oval(r:number){
    const s=new T.Shape();
    s.absarc(0,half,r,0,Math.PI,false);
    s.absarc(0,-half,r,Math.PI,2*Math.PI,false);
    s.closePath();
    return s;
  }
  const track=oval(47);
  track.holes.push(oval(36.5));
  p.add(0xa34b41,new T.ExtrudeGeometry(track,{depth:1,bevelEnabled:false}).rotateX(-Math.PI/2),0,-1,0);
  p.add(0x779644,new T.ShapeGeometry(oval(36.5)).rotateX(-Math.PI/2),0,0,0);
  for(let i=0;i<=8;i++){
    const r=36.5+i*1.22,s=oval(r+.07);
    s.holes.push(oval(r));
    p.add(white,new T.ShapeGeometry(s).rotateX(-Math.PI/2),0,.025,0);
  }
  for(let i=-5;i<=5;i++)box(i%2?0x75943e:0x819f48,0,.012,i*9,66,.016,9);
  for(const side of [-1,1]){
    box(white,side*33,.04,0,.12,.02,99);
    box(white,0,.04,side*49.5,66,.02,.12);
    for(const x of [-3.66,3.66])box(white,x,1.22,side*49.5,.12,2.44,.12);
    box(white,0,2.44,side*49.5,7.44,.12,.12);
    for(let i=0;i<10;i++)box(i%2?stone:0xc9c9bb,side*(49+i*.9),i*.25,0,.91,i*.5+1,84);
    for(let j=-5;j<=5;j++)box(white,side*56,5,j*8,.23,10,.23);
    box(blue,side*60,4.7,0,1,11,84);
    p.add(roof,new T.BoxGeometry(14,.46,87).rotateZ(-side*.1),side*55,10,0);
    box(white,side*48,10.64,0,.22,.52,87);
    for(const end of [-1,1]){
      const x=side*56,z=end*47;
      p.add(blue,new T.CylinderGeometry(3.9,3.9,6.8,6),x,2.7,z);
      for(const y of [1,5.9])p.add(white,new T.CylinderGeometry(4,4,.34,6),x,y,z);
      p.add(roof,new T.ConeGeometry(4.5,4,6),x,8.15,z);
      for(let j=0;j<6;j++){
        const a=(j+.5)*Math.PI/3;
        box(white,x+3.4*Math.sin(a),3.7,z+3.4*Math.cos(a),1.68,2.54,.12,a);
        box(0x37536b,x+3.5*Math.sin(a),3.7,z+3.5*Math.cos(a),1.38,2.25,.1,a);
      }
    }
  }
  box(white,0,.04,0,66,.02,.13);
  p.add(white,new T.RingGeometry(9.1,9.25,40).rotateX(-Math.PI/2),0,.056,0);
  for(let i=-6;i<=6;i++){
    const a=i*.113,x=56*Math.sin(a),z=42+56*Math.cos(a);
    box(blue,x,2.5,z,6.5,7,10,a);
    box(roof,x,6.2,z,6.65,.55,10.8,a);
    box(white,x-5*Math.sin(a),4.3,z-5*Math.cos(a),5.9,1.3,.28,a);
  }
  const mesh=p.mesh('Slottsskogsvallen');
  mesh.position.set(arenaSite.east-origin.origin_easting,arenaSite.level,origin.origin_northing-arenaSite.north);
  mesh.rotation.y=arenaSite.yaw;
  return mesh;
}
