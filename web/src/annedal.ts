import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Metres from the nave centre. Local +Z points towards the southern choir.
export function annedal(ring:number[][],ground:(x:number,y:number)=>number){
  const x=Math.min(...ring.map(p=>p[0]))+18.85;
  const y=Math.min(...ring.map(p=>p[1]))+27;
  const brick=0x994833,stone=0xb6a597,copper=0x51746b,tile=0x563832,glass=0x292b31;
  const parts:T.BufferGeometry[]=[];
  function part(g:T.BufferGeometry,color:number,a:number,h:number,b:number){
    const c=new T.Color(color),n=g.attributes.position.count;
    const rgb=new T.BufferAttribute(new Float32Array(3*n),3);
    for(let i=0;i<n;i++)rgb.setXYZ(i,c.r,c.g,c.b);
    g.setAttribute('color',rgb);
    parts.push(g.translate(a,h,b));
  }
  function box(a:number,b:number,w:number,d:number,lo:number,hi:number,c=brick){
    part(new T.BoxGeometry(w,hi-lo,d),c,a,(hi+lo)/2,b);
  }
  function drum(a:number,b:number,r:number,top:number,lo:number,hi:number,c:number){
    part(new T.CylinderGeometry(top,r,hi-lo,16),c,a,(lo+hi)/2,b);
  }
  box(0,0,27,44,-6,15);
  box(0,0,27.5,44.5,-7,1.6,stone);
  box(3,-17,24,11,-6,12);
  box(3,-17,24.6,11.6,12,13,tile);
  drum(3,22,4.6,4.6,-6,12,brick);
  drum(3,22,5,0,12,18,tile);
  box(1,16,24,11,-6,13);
  // Steep glazed tile roof, ridge running north to south.
  for(const side of [-1,1]){
    part(new T.BoxGeometry(20,.65,45).rotateZ(-side*.78),tile,side*7,21.8,0);
    for(const z of [22*side]){
      part(new T.BoxGeometry(18.9,18.9,.45).rotateZ(Math.PI/4),brick,0,14.95,z);
    }
    for(let i=-2;i<=2;i++){
      const a=13.55*side,b=i*5;
      box(a,b,.35,3.2,4,11,stone);
      box(a+side*.15,b,.3,2.7,4.3,11,glass);
      for(const [r,c] of [[1.6,stone],[1.35,glass]]){
        part(new T.CylinderGeometry(r,r,.4,20).rotateZ(Math.PI/2),c,a+(r===1.6?0:.18)*side,11,b);
      }
      box(a+.35*side,b,.13,.14,4.2,12.4,stone);
      box(a,b+2.5,1.5,.75,-3,14);
    }
  }
  // Southwest belfry and its attached round stair.
  box(-9,16,10,10,-8,34);
  for(const h of [2,23,30,34])box(-9,16,10.6,10.6,h-.48,h,stone);
  drum(-14.8,20,2,2,-6,21,brick);
  drum(-14.8,20,2.25,.65,21,24,copper);
  drum(-14.8,20,.7,0,24,26,copper);
  for(let i=0;i<4;i++){
    const angle=i*Math.PI/2,s=Math.sin(angle),c=Math.cos(angle);
    function face(g:T.BufferGeometry,col:number,u:number,h:number,r:number){
      part(g.rotateY(angle),col,-9+u*c+r*s,h,16-u*s+r*c);
    }
    for(const u of [-2.4,0,2.4]){
      face(new T.BoxGeometry(1.45,3.7,.2),glass,u,25.6,5);
      face(new T.CylinderGeometry(.725,.725,.2,16).rotateX(Math.PI/2),glass,u,27.45,5);
    }
    face(new T.CylinderGeometry(1.55,1.55,.18,24).rotateX(Math.PI/2),0xefd498,0,32,5);
    face(new T.BoxGeometry(.14,1.2,.15),glass,0,32.55,5.13);
    face(new T.BoxGeometry(.94,.15,.15),glass,.43,32,5.13);
  }
  const cap=[[34,7.6],[35,6.6],[38,5.6],[40,4],[41,2],[44,1.9],[44.5,2.6],[46,1.6],[51,.16]];
  for(let i=1;i<cap.length;i++){
    const [lo,r]=cap[i-1],[hi,t]=cap[i];
    part(new T.CylinderGeometry(t,r,hi-lo,i<3?4:8).rotateY(Math.PI/4),copper,-9,(hi+lo)/2,16);
  }
  drum(-9,16,.14,.12,51,53,0xe7bd70);
  box(-9,16,1.55,.22,52,52.22,0xe7bd70);
  const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true}));
  mesh.position.set(x,ground(x,y),-y);
  mesh.rotation.y=-.049;
  return mesh;
}
