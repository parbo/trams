import {annedal} from '../src/annedal.ts';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
for(const name of ['outbound-full','inbound-full']){
  const read=f=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+f,import.meta.url)));
  const p=read('route.json').projection;
  const church=read('scenery/index.json').chunks.flatMap(c=>read(c.url).features).find(f=>f.id==='way/34590578');
  const model=annedal(church.coordinates[0],()=>25);
  assert(Math.abs(model.position.x+p.origin_easting-318424)<1);
  assert(Math.abs(-model.position.z+p.origin_northing-6397962)<1);
  const pos=model.geometry.attributes.position;
  assert(pos.array.every(Number.isFinite));
  const top=Array.from({length:pos.count},(_,i)=>i).filter(i=>pos.getY(i)>50);
  assert(top.length && top.every(i=>pos.getX(i)<0 && pos.getZ(i)>0));
}
