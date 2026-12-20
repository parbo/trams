import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Box3,Raycaster,Vector3} from 'three';

const bytes=readFileSync(new URL('../public/models/hisingsbron.glb',import.meta.url));
const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const tower=scene.getObjectByName('Hisingsbron'),deck=scene.getObjectByName('Arpeggio');
const lipstick=scene.getObjectByName('Lappstiftet');
const bounds=new Box3().setFromObject(lipstick);
assert(Math.abs(bounds.max.y-88)<.01);
assert(Math.abs(bounds.min.x-183.7)<1&&Math.abs(bounds.max.x-225.3)<1);
assert(Math.abs(bounds.min.z+1212)<1&&Math.abs(bounds.max.z+1166)<1);
const {originEasting,originNorthing}=tower.userData;
const ramps=scene.getObjectByName('Road_approaches');
assert(ramps);
// Probe the actual baked asphalt, including both joins to the main deck.
scene.updateMatrixWorld(true);
function roadHeight(x,y,object){
  const origin=new Vector3(240.86964+.852535*x-.52267*y,35,-1365.93948-.52267*x-.852535*y);
  const hits=new Raycaster(origin,new Vector3(0,-1,0)).intersectObject(object);
  const face=hits.find(h=>h.object.material.name==='asphalt');
  assert(face,'Missing carriageway at '+x+', '+y);
  return face.point.y;
}
for(const side of [-1,1]){
  for(const [y,inside] of [[-125,1],[380,-1]]){
    const x=side*8.42;
    assert(Math.abs(roadHeight(x,y-.05*inside,ramps)-roadHeight(x,y+.05*inside,deck))<.03);
  }
  for(let y=-380;y< -125;y+=2)roadHeight(side*10,y,ramps);
  const north=side<0?[[380,-8.42],[425,-6.5],[455,-3.2],[482,3.7],[496,5.4]]:
                     [[380,8.42],[440,9.9],[480,17.8],[542,37.4]];
  for(let i=1;i<north.length;i++){
    const [a,x]=north[i-1],[b,z]=north[i];
    for(let y=a+.5;y<b;y+=2)roadHeight(x+(z-x)*(y-a)/(b-a),y,ramps);
  }
  assert(Math.abs(roadHeight(side*10,-285,ramps)-6.1)<.25);
}
assert(Math.abs(new Box3().setFromObject(tower).max.y-53)<.5);
for(const name of ['inbound','outbound','inbound-full','outbound-full']){
  const p=JSON.parse(readFileSync(new URL('../public/routes/'+name+'/route.json',import.meta.url)));
  scene.position.set(originEasting-p.projection.origin_easting,0,p.projection.origin_northing-originNorthing);
  scene.updateMatrixWorld(true);
  const stops=p.stops.filter(s=>['Frihamnen','Nils Ericsonsplatsen'].includes(s.name));
  const crossing=p.path.filter(q=>q.distance_m>=stops[0].distance_m&&q.distance_m<=stops[1].distance_m);
  const crest=crossing.reduce((a,b)=>a.z>b.z?a:b);
  const centre=new Box3().setFromObject(lipstick).getCenter(new Vector3());
  const approach=Math.min(...crossing.map(q=>Math.hypot(q.x-centre.x,q.y+centre.z)));
  assert(approach>90&&approach<180,name+' tower offset '+approach);
  const ray=new Raycaster();
  const gaps=[];
  for(const q of crossing){
    const along=(q.distance_m-crest.distance_m)*(name.startsWith('outbound')?1:-1);
    if(along < -645 || along > 365)continue;
    const origin=new Vector3(q.x,q.z+2,-q.y);
    const index=crossing.indexOf(q),next=crossing[index+1];
    const right=new Vector3(next.y-q.y,0,next.x-q.x).normalize();
    for(const side of [-1,1]){
      ray.set(origin,right.clone().multiplyScalar(side));
      const [edge]=ray.intersectObject(scene);
      if(edge)assert(edge.distance>1.55,'Track obstruction '+name+' '+q.distance_m+' '+edge.distance);
    }
    ray.set(origin,new Vector3(0,-1,0));
    const [hit]=ray.intersectObjects([deck,scene.getObjectByName('City_tram_viaduct')]);
    assert(hit,'Missing deck at '+q.distance_m);
    gaps.push(hit.distance-2);
    ray.set(origin,new Vector3(0,1,0));
    const [overhead]=ray.intersectObject(scene);
    if(overhead)assert(overhead.distance>3.1,'Insufficient clearance at '+q.distance_m);
  }
  console.log(name,gaps.length,Math.min(...gaps),Math.max(...gaps));
  assert(gaps.length>100);
  assert(Math.min(...gaps)>.01&&Math.max(...gaps)<.45);
}
