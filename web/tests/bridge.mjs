import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Box3,Raycaster,Vector3} from 'three';
import {Terrain} from '../src/terrain.ts';
import {roadMesh,deckWays} from '../src/roads.ts';
import {RoadTraffic} from '../src/cars.ts';
import {position} from '../src/traffic.ts';

const bytes=readFileSync(new URL('../public/models/hisingsbron.glb',import.meta.url));
const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const tower=scene.getObjectByName('Hisingsbron'),deck=scene.getObjectByName('Arpeggio');
const lipstick=scene.getObjectByName('Lappstiftet');
const platinan=scene.getObjectByName('Platinan');
assert(platinan);
const bounds=new Box3().setFromObject(lipstick);
assert(Math.abs(bounds.max.y-88)<.01);
assert(Math.abs(bounds.min.x-183.7)<1&&Math.abs(bounds.max.x-225.3)<1);
assert(Math.abs(bounds.min.z+1212)<1&&Math.abs(bounds.max.z+1166)<1);
const {originEasting,originNorthing}=tower.userData;
const ramps=scene.getObjectByName('Road_approaches');
assert(ramps);
const cutting=scene.getObjectByName('Krakowgatan');
assert(cutting);
// Probe the actual baked asphalt, including both joins to the main deck.
scene.updateMatrixWorld(true);
// Check the actual city street meshes against the exported asphalt tops.
const routeData=file=>JSON.parse(readFileSync(new URL('../public/routes/'+file+'.json',import.meta.url)));
const terrain=new Terrain(routeData('terrain'),routeData('outbound/route'),routeData('outbound/traffic'));
const roads=new Map();
for(const chunk of routeData('outbound/scenery/index').chunks){
  const [x,y,a,b]=chunk.bounds;
  if(x>600||a< -120||y>1950||b<930)continue;
  const {features}=routeData('outbound/'+chunk.url.slice(0,-5));
  for(const f of features){
    if(f.kind!=='street'||f.geometry!=='LineString'||deckWays.has(f.id)||roads.has(f.id))continue;
    const mesh=roadMesh(f.coordinates,f.tags,(x,y)=>(terrain.ground(x,y)??1.5)-.15);
    if(!mesh)continue;
    mesh.geometry.computeBoundingBox();
    mesh.name=f.id;
    roads.set(f.id,mesh);
  }
}
for(const id of ['480082421','894198610','1017590373','655070759','218651373','1022919177']){
  const mesh=roads.get('way/'+id);
  assert(mesh?.geometry.attributes.lane,'Missing lane paint on approach '+id);
  assert.equal(mesh.material.color.getHexString(),'505960');
}
const rayDown=new Raycaster(new Vector3(),new Vector3(0,-1,0));
let probes=0,worst=-Infinity,coveredBy='';
ramps.traverse(mesh=>{
  if(mesh.material?.name!=='asphalt')return;
  const {index,attributes}=mesh.geometry;
  const vertex=i=>new Vector3().fromBufferAttribute(attributes.position,index.getX(i)).applyMatrix4(mesh.matrixWorld);
  for(let i=0;i<index.count;i+=3){
    const a=vertex(i),b=vertex(i+1),c=vertex(i+2);
    if(b.clone().sub(a).cross(c.clone().sub(a)).normalize().y<.95)continue;
    const box=new Box3().setFromPoints([a,b,c]);
    box.min.y=-Infinity;box.max.y=Infinity;
    const nearby=[...roads.values()].filter(r=>r.geometry.boundingBox.intersectsBox(box));
    const n=Math.ceil(Math.max(a.distanceTo(b),a.distanceTo(c),b.distanceTo(c))/1.5);
    for(let j=0;j<=n;j++)for(let k=0;k<=n-j;k++){
      const p=a.clone().multiplyScalar(1-(j+k)/n).addScaledVector(b,j/n).addScaledVector(c,k/n);
      rayDown.ray.origin.set(p.x,40,p.z);
      const [hit]=rayDown.intersectObjects(nearby);
      if(hit){
        if(hit.point.y-p.y>worst){worst=hit.point.y-p.y;coveredBy=hit.object.name}
        probes++;
      }
    }
  }
});
console.log(probes,'street overlaps, minimum clearance',-worst,coveredBy);
assert(probes>100&&worst<-.01,'A street can cover a road ramp');
function roadRay(x,y){
  const origin=new Vector3(240.86964+.852535*x-.52267*y,100,-1365.93948-.52267*x-.852535*y);
  return new Raycaster(origin,new Vector3(0,-1,0));
}
// Probe one point in each mapped roof section, clear of roof planting.
for(const [x,y,z] of [[85,-231,52.5],[38,-240,67],[45,-279,25],
  [52,-224,25.5],[43,-244,72],[29,-227,61],[68,-251,61]]){
  const roof=roadRay(x,y).intersectObject(platinan).find(h=>h.object.material.name==='terrace');
  assert(roof&&Math.abs(roof.point.y-z)<.02,'Platinan roof at '+[x,y]);
}
const glazing=platinan.children.find(o=>o.material?.name==='platinum');
assert(glazing&&glazing.geometry.index.count>150);
function roadHeight(x,y,object){
  const hits=roadRay(x,y).intersectObject(object);
  const face=hits.find(h=>h.object.material.name==='asphalt');
  assert(face,'Missing carriageway at '+x+', '+y);
  return face.point.y;
}
for(const centre of [-344.5,-328.5])for(const offset of [-3.6,0,3.6]){
  let crossed=false;
  for(let x=-264.5;x<-23;x+=1){
    const ray=roadRay(x,centre+offset);
    const surfaces=ray.intersectObject(cutting);
    const low=surfaces.find(h=>h.object.material.name==='asphalt'&&h.point.y<0);
    assert(low&&low.point.y>=-4.2&&low.point.y< -3,'Missing depressed lane '+[x,centre+offset]);
    const uv=terrain.shore.mask.image;
    const i=Math.floor((low.point.x-terrain.west)*1.5),j=Math.floor((-low.point.z-terrain.south)*1.5);
    assert.equal(uv.data[j*uv.width+i],64,'Terrain covers lower road');
    const upper=surfaces.find(h=>h.object.material.name==='asphalt'&&h.point.y>0);
    if(upper){
      crossed=true;
      assert(upper.point.y-low.point.y>5.4,'Low crossing deck');
    }
  }
  assert(crossed);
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
  for(let id=1589920142;id<1589920149;id++)assert(p.hidden_buildings.includes('way/'+id));
  scene.position.set(originEasting-p.projection.origin_easting,0,p.projection.origin_northing-originNorthing);
  scene.updateMatrixWorld(true);
  const stops=p.stops.filter(s=>['Frihamnen','Nils Ericsonsplatsen'].includes(s.name));
  const crossing=p.path.filter(q=>q.distance_m>=stops[0].distance_m&&q.distance_m<=stops[1].distance_m);
  const crest=crossing.reduce((a,b)=>a.z>b.z?a:b);
  const traffic=new RoadTraffic();
  traffic.reset(p,routeData(name+'/traffic'));
  const lanes=traffic.roads.get('Hisingsbron');
  assert.equal(lanes.length,2);
  const listener=position(lanes[0].path,440);
  traffic.render(0,listener,false);
  assert.equal(traffic.cars.length,0);
  const asphalt=[];
  for(const group of [deck,ramps])group.traverse(m=>{if(m.material?.name==='asphalt')asphalt.push(m)});
  for(const [i,lane] of lanes.entries()){
    assert(lane.length>850);
    assert.equal(lane.path.at(-1)[3]<lane.path[0][3],i===1);
    for(let d=3;d<lane.length-3;d+=2){
      const point=position(lane.path,d);
      rayDown.ray.origin.copy(point).y+=.5;
      const hit=rayDown.intersectObjects(asphalt)[0];
      // Slip-road asphalt overlays the main surface at the southern merge.
      assert(hit&&hit.distance>.41&&hit.distance<.525,name+' asphalt gap '+i+' at '+d+' '+hit?.distance);
      assert(crossing.every(q=>Math.hypot(q.x-point.x,q.z-point.y,q.y+point.z)>3.5),name+' rail conflict '+i+' at '+d);
    }
  }
  for(let t=1;t<=150;t++){
    traffic.render(t,listener,true);
    for(const lane of lanes)assert(traffic.cars.some(c=>c.lane===lane&&c.point.distanceTo(listener)<180));
  }
  traffic.render(151,listener,false);
  assert.equal(traffic.cars.length,0);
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
