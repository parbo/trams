import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Raycaster,Vector3} from 'three';
import {stadium} from '../src/stadium.ts';
import {campus,pedagogen} from '../src/pedagogen.ts';
import {gustavSquare} from '../src/gustav.ts';
import {DistrictGround,Terrain} from '../src/terrain.ts';

const load=(name,file)=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+file,import.meta.url)));
for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const pack=load(name,'route.json'),origin=pack.projection;
  const found=new Set();
  let monument=false;
  for(const chunk of load(name,'scenery/index.json').chunks){
    for(const f of load(name,chunk.url).features){
      if(f.id==='relation/12798352'){
        const square=gustavSquare(f.coordinates[0],origin);
        const bounds=new Box3().setFromObject(square);
        assert(Math.abs(bounds.max.y-9.665)<.02);
        const ray=new Raycaster(square.localToWorld(new Vector3(0,12,0)),new Vector3(0,-1,0));
        assert(ray.intersectObject(square)[0].point.y>9.6);
        for(const [x,y] of f.coordinates[0])assert(bounds.clone().expandByScalar(.01).containsPoint(new Vector3(x,2.9,-y)));
        monument=true;
      }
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
  assert(monument);
  if(name.endsWith('-full')){
    const arena=stadium(origin),bounds=new Box3().setFromObject(arena);
    const traffic=load(name,'traffic.json');
    const terrain=new Terrain(load(name,'../terrain.json'),pack,traffic);
    const district=new DistrictGround(pack,traffic,terrain,load(name,'../sources/southern-ground.json'));
    for(let i=-46;i<=46;i++)for(let j=-88;j<=88;j++){
      if(Math.hypot(i,Math.max(0,Math.abs(j)-42.195))>46.5)continue;
      const v=arena.localToWorld(new Vector3(i,0,j));
      assert(district.ground(v.x,-v.z)-.4<v.y-.1,'Terrain through running track');
    }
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
