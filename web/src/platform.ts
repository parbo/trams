import * as T from 'three';

// Follow the same right-hand offset and elevation as the platform walkers.
export function platformGeometry(marker:number,at:(distance:number)=>T.Vector3){
  const vertices:number[]=[];
  const up=new T.Vector3(0,1,0);
  function section(d:number){
    const right=at(d+1).sub(at(d-1)).cross(up).normalize();
    const edge=at(d).addScaledVector(right,1.6);
    const outer=edge.clone().addScaledVector(right,2.8);
    return [edge.clone().addScaledVector(up,.18),outer.clone().addScaledVector(up,.18),
      outer.addScaledVector(up,-.1),edge.addScaledVector(up,-.1)];
  }
  function quad(a:T.Vector3,b:T.Vector3,c:T.Vector3,d:T.Vector3){
    for(const p of [a,b,c,a,c,d])vertices.push(p.x,p.y,p.z);
  }
  let prev=section(marker-30);
  quad(prev[3],prev[2],prev[1],prev[0]);
  for(let offset=-29;offset<=4;offset++){
    const next=section(marker+offset);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      quad(prev[i],prev[j],next[j],next[i]);
    }
    prev=next;
  }
  quad(prev[0],prev[1],prev[2],prev[3]);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.computeVertexNormals();
  return geometry;
}
