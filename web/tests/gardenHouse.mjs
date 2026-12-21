import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3} from 'three';
import {gardenHouse} from '../src/gardenHouse.ts';

for(const name of ['outbound-full','inbound-full']){
  const load=f=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+f,import.meta.url)));
  const stop=load('route.json').stops.find(s=>s.name==='Botaniska Trädgården');
  let rows=0;
  for(const tile of load('scenery/index.json').chunks){
    for(const f of load(tile.url).features){
      if(f.kind!=='building'||Math.hypot(f.bounds[0]-stop.track_x,f.bounds[1]-stop.track_y)>350)continue;
      if(f.tags.house!=='terraced'&&f.id!=='way/185812906')continue;
      const mesh=gardenHouse(f.coordinates[0],f.tags,0,2);
      const bounds=new Box3().setFromObject(mesh);
      assert(bounds.max.y<11&&bounds.max.y>4);
      assert(mesh.geometry.attributes.normal.array.every(Number.isFinite));
      if(f.tags.house==='terraced')rows++;
      else assert(bounds.max.y<7);
    }
  }
  assert(rows>=100);
  console.log(name,rows,'terraced plots checked');
}
