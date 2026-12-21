import {grove} from '../src/grove.ts';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
for(const name of ['outbound-full','inbound-full','outbound','inbound']){
  const read=f=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+f+'.json',import.meta.url)));
  const root=grove(read('route'),read('traffic'),()=>22);
  const full=name.endsWith('-full');
  assert.equal(root.children.filter(o=>!o.name).length,full?6:0);
  const count=root.children.filter(o=>o.name==='park').reduce((n,o)=>n+o.count,0)/2;
  assert(count>(full?12000:400));
  console.log(name,count,'park trees');
  for(const mesh of root.children){
    assert(mesh.count>(mesh.name?0:150));
    assert(mesh.instanceMatrix.array.every(Number.isFinite));
  }
}
