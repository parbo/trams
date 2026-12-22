import assert from 'node:assert/strict';
import {gardenBridge,roadMesh,roadStyle} from '../src/roads.ts';
import {readFileSync} from 'node:fs';
import {Raycaster,Vector3} from 'three';
import {steel} from '../src/rails.ts';
import {surfaceDepth} from '../src/surfaceDepth.ts';

const surfaces=['ground','grass','paving'].map(surfaceDepth);
for(const highway of ['footway','cycleway','residential']){
  surfaces.push(roadMesh([[0,0],[10,0]],{highway},()=>0).material);
}
surfaces.push(surfaceDepth('bed'),steel);
for(const slope of [0,1,16,128]){
  let previous=Infinity;
  for(const m of surfaces){
    assert(m.polygonOffset);
    const depth=m.polygonOffsetUnits+slope*m.polygonOffsetFactor;
    assert(depth<previous,'Depth conflict at slope '+slope);
    previous=depth;
  }
}

for(const direction of ['outbound-full','inbound-full']){
  const load=f=>JSON.parse(readFileSync(new URL('../public/routes/'+direction+'/'+f,import.meta.url)));
  const pack=load('route.json');
  const spans=load('scenery/index.json').chunks.flatMap(c=>load(c.url).features)
    .filter(f=>f.id==='way/4303184'||f.id==='way/1015934906')
    .map(f=>gardenBridge(f.id,f.coordinates,f.tags,pack.projection.origin_easting));
  assert.equal(spans.length,2);
  for(const span of spans){
    let probes=0;
    for(let i=1;i<pack.path.length;i++){
      const p=pack.path[i-1],q=pack.path[i];
      const a=new Vector3(p.x,p.z,-p.y),b=new Vector3(q.x,q.z,-q.y);
      for(let j=0;j<a.distanceTo(b);j+=.5){
        const ray=new Raycaster(a.clone().lerp(b,j/a.distanceTo(b)),new Vector3(0,1,0));
        const [hit]=ray.intersectObject(span,false);
        if(hit){assert(hit.distance>4.7);probes++}
      }
    }
    assert(probes>0,direction+' missing overpass');
  }
}

const major={highway:'secondary',lanes:'3'};
assert(roadStyle(major).width>roadStyle({highway:'secondary',lanes:'2'}).width);
assert.equal(roadStyle({...major,width:'8.5'}).width,8.5);
assert.equal(roadStyle({highway:'footway'}).width,2.5);
assert.equal(roadStyle({...major,tunnel:'yes'}),undefined);
assert.equal(roadStyle({highway:'corridor'}),undefined);
const grade=(x,y)=>2+.01*x+.02*y;
const path=[[0,0],[0,0],[0,20],[20,20]];
const mesh=roadMesh(path,major,grade);
const {position,lane}=mesh.geometry.attributes;
assert.equal(position.count,27);
for(let i=0;i<position.count;i++){
  assert.equal(lane.getX(i),(i%3)*1.5);
  assert.equal(lane.getZ(i),3);
  assert(Math.abs(grade(position.getX(i),-position.getZ(i))-position.getY(i))<1e-5);
}
assert.equal(lane.getY(position.count-1)-lane.getY(0),40);
assert.equal(roadMesh(path,{highway:'path'},grade).geometry.attributes.lane,undefined);
assert.equal(roadMesh([[0,0],[0,0]],major,grade),undefined);
