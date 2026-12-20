import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Box3,Raycaster,Vector3} from 'three';

const bytes=readFileSync(new URL('../public/models/brunnsparken.glb',import.meta.url));
const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const platforms=scene.getObjectByName('Brunnsparken');
const uv=scene.getObjectByName('NordstanGlass').geometry.getAttribute('uv');
assert(uv.count>=26);
for(let i=0;i<uv.count;i++){
  assert(uv.getX(i)>.25&&uv.getX(i)<.73);
  assert(uv.getY(i)>.22&&uv.getY(i)<.70);
}
const {originEasting,originNorthing}=platforms.userData;
const stations=['Centralstationen','Nils_Ericson_Terminalen','Grand_Central'].map(name=>scene.getObjectByName(name));
for(const [i,station] of stations.entries()){
  assert(station);
  const box=new Box3().setFromObject(station);
  assert(Math.abs(box.max.y-[21.7,13.8,24.125][i])<.25);
  assert(station.children.some(o=>o.material.name==='railglass'));
}
assert.equal(scene.children.filter(o=>o.name.startsWith('CENTRALSTATION')).length,2);
for(const [i,x,y,h] of [[0,33,-11.9,5],[2,4,261,8],[2,4,254,11.8]]){
  const u=4/Math.sqrt(17),v=u/4;
  const start=new Vector3(319596.964132-originEasting+x*u-y*v,h,originNorthing-6400285.980401-x*v-y*u);
  const hits=new Raycaster(start,new Vector3(u,0,-v)).intersectObject(stations[i]);
  assert(hits.find(hit=>hit.object.material.name==='railglass'&&hit.distance<4),'Missing exterior arch glazing');
}
const svea=scene.getObjectByName('Sveahuset');
assert(svea.children.some(o=>o.material.name==='carving'));
const block=new Box3().setFromObject(svea);
assert(block.max.y>23&&block.max.y<25);
// Sample both windows in each of the six paired bays from Västra Hamngatan.
const wallStart=new Vector3(2250.64856+316796.964132-originEasting,11.9,originNorthing-6396385.980401-3542.86566);
const along=new Vector3(-12.65052,0,-50.45672);
const pitch=along.length()*.44/6;
along.normalize();
const inward=new Vector3(along.z,0,-along.x);
for(let i=0;i<6;i++)for(const offset of [-.5,0,.5]){
  const eye=wallStart.clone().addScaledVector(along,(i+.5)*pitch+offset).addScaledVector(inward,-10);
  const [hit]=new Raycaster(eye,inward).intersectObject(svea);
  assert.equal(hit?.object.material.name,offset===0?'plinth':'shadowglass');
}
const fountain=new Box3().setFromObject(scene.getObjectByName('Johanna'));
assert(fountain.max.y-fountain.min.y>7);
const hotel=scene.getObjectByName('Hotel_Eggers');
const bounds=new Box3().setFromObject(hotel);
assert(bounds.min.x>434&&bounds.max.x<489&&bounds.max.y>21);
assert.equal(scene.children.filter(o=>o.name.startsWith('Eggers_lettering')).length,2);
assert(hotel.children.some(o=>o.material.name==='awning'));

for(const name of ['inbound','outbound','inbound-full','outbound-full']){
  const p=JSON.parse(readFileSync(new URL('../public/routes/'+name+'/route.json',import.meta.url)));
  scene.position.set(originEasting-p.projection.origin_easting,0,p.projection.origin_northing-originNorthing);
  scene.updateMatrixWorld(true);
  for(const station of stations){
    const box=new Box3().setFromObject(station);
    const gap=Math.min(...p.path.map(q=>box.distanceToPoint(new Vector3(q.x,q.z,-q.y))));
    assert(gap>3&&gap<180,name+' station alignment '+station.name+' '+gap);
  }
  const stop=p.stops.find(s=>s.name==='Brunnsparken');
  assert.equal(stop.platform_code,name.startsWith('out')?'B2':'C1');
  const ray=new Raycaster(),up=new Vector3(0,1,0),down=new Vector3(0,-1,0);
  let hotelSections=0;
  const centre=new Box3().setFromObject(hotel).getCenter(new Vector3());
  for(const [i,pnt] of p.path.entries()){
    const origin=new Vector3(pnt.x,pnt.z,-pnt.y);
    if(origin.distanceTo(centre)>48)continue;
    const next=p.path[i+1];
    const right=new Vector3(next.y-pnt.y,0,next.x-pnt.x).normalize();
    for(const h of [1,2.7,3.6]){
      ray.set(origin.clone().addScaledVector(up,h),right.clone().multiplyScalar(name.startsWith('out')?1:-1));
      const [hit]=ray.intersectObject(hotel);
      if(hit){
        assert(hit.distance>1.55,'Hotel encroaches on '+name);
        hotelSections++;
      }
    }
  }
  assert(hotelSections>=9,'Missing hotel frontage on '+name);
  let board=0;
  for(let offset=-85;offset<=80;offset++){
    const d=stop.distance_m+offset;
    const index=p.path.findIndex(q=>q.distance_m>d);
    const a=p.path[index-1],b=p.path[index];
    const at=q=>new Vector3(q.x,q.z,-q.y);
    const right=at(b).sub(at(a)).cross(up).normalize();
    const origin=at(a).lerp(at(b),(d-a.distance_m)/(b.distance_m-a.distance_m));
    if(offset<=-3&&offset>=-30){
      ray.set(origin.clone().addScaledVector(right,2).add(up),down);
      const [hit]=ray.intersectObject(platforms);
      assert(hit&&hit.distance>.62&&hit.distance<1.01,'Platform gap at '+name+' '+offset+' '+hit?.distance);
      board++;
    }
    for(const h of [.4,1.8,3.2]){
      for(const side of [-1,1]){
        ray.set(origin.clone().addScaledVector(up,h),right.clone().multiplyScalar(side));
        const [hit]=ray.intersectObject(scene);
        assert(!hit||hit.distance>1.41,'Obstruction at '+name+' '+offset+' '+hit?.distance);
      }
    }
  }
  console.log(name,stop.platform_code,board,'boarding samples and 166 clearance sections checked');
}
