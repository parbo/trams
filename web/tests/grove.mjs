import {grove} from '../src/grove.ts';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
for(const name of ['outbound-full','inbound-full']){
  const read=f=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+f+'.json',import.meta.url)));
  const root=grove(read('route'),read('traffic'),()=>22);
  assert.equal(root.children.length,4);
  for(const mesh of root.children){
    assert(mesh.count>150);
    assert(mesh.instanceMatrix.array.every(Number.isFinite));
  }
}
