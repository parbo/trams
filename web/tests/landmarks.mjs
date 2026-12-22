import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Raycaster,Vector3} from 'three';
import {stadium} from '../src/stadium.ts';
import {campus,pedagogen} from '../src/pedagogen.ts';

const load=(name,file)=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+file,import.meta.url)));
for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const pack=load(name,'route.json'),origin=pack.projection;
  const found=new Set();
  for(const chunk of load(name,'scenery/index.json').chunks){
    for(const f of load(name,chunk.url).features){
      if(!campus.has(f.id)||found.has(f.id))continue;
      assert(!pack.hidden_buildings.includes(f.id));
      found.add(f.id);
      const ring=f.coordinates[0],model=pedagogen(campus.get(f.id),ring,0);
      const bounds=new Box3().setFromObject(model);
      assert(bounds.max.y>18&&bounds.max.y<24);
      assert(model.geometry.attributes.position.array.every(Number.isFinite));
      for(const [x,y] of ring)assert(bounds.clone().expandByScalar(.01).containsPoint(new Vector3(x,0,-y)));
    }
  }
  assert.equal(found.size,3);
  if(name.endsWith('-full')){
    const arena=stadium(origin),bounds=new Box3().setFromObject(arena);
    assert(bounds.max.y>28&&bounds.max.y<31);
    const closest=Math.min(...pack.path.map(p=>Math.hypot(p.x-arena.position.x,p.y+arena.position.z)));
    assert(closest>70&&closest<500);
    for(let i=0;i<60;i++){
      const a=i*Math.PI/30;
      const start=arena.localToWorld(new Vector3(41*Math.sin(a),20,41*Math.cos(a)+(i<15||i>45?42:-42)));
      const hit=new Raycaster(start,new Vector3(0,-1,0)).intersectObject(arena)[0];
      assert(hit&&Math.abs(hit.point.y-18.86)<.06);
    }
  }
}
