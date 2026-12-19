import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const load=file=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+file,import.meta.url)));
  const hidden=new Set(load('route.json').hidden_buildings);
  const seen=new Set(),walls=new Map();
  for(const tile of load('scenery/index.json').chunks){
    for(const f of load(tile.url).features){
      if(f.kind!=='building'||hidden.has(f.id)||seen.has(f.id))continue;
      seen.add(f.id);
      const ring=f.coordinates[0];
      let area=0;
      for(let i=1;i<ring.length;i++)area+=ring[i-1][0]*ring[i][1]-ring[i-1][1]*ring[i][0];
      if(area<0)ring.reverse();
      for(let i=1;i<ring.length;i++){
        const key=ring[i-1]+'>'+ring[i];
        const owner=walls.get(key);
        assert(!owner||owner===f.id,name+' duplicate wall '+owner+' and '+f.id);
        walls.set(key,f.id);
      }
    }
  }
  assert(seen.has('way/26251811')&&seen.has('way/13704178'));
  assert(seen.size>750);
  console.log(name,seen.size,'buildings,',hidden.size,'overlays removed');
}
