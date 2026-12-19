import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3} from 'three';
import {runningRails} from '../src/rails.ts';

for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const load=file=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+file+'.json',import.meta.url)));
  const {path,branch}=load('traffic');
  const line=load('route').path.map(p=>new Vector3(p.x,p.z,-p.y));
  const points=rows=>rows.map(([,x,y,z])=>new Vector3(x,y,z));
  for(const route of [line,points(path),points(branch.path)]){
    const g=runningRails(route);
    const {position,normal,uv}=g.attributes;
    assert.equal(g.index.count,(route.length-1)*12);
    const at=i=>new Vector3().fromBufferAttribute(position,i);
    for(let i=0;i<route.length;i++){
      const n=i*4;
      const left=at(n).lerp(at(n+1),.5),right=at(n+2).lerp(at(n+3),.5);
      assert(Math.abs(left.distanceTo(right)-1.435)<.002);
      assert(left.lerp(right,.5).distanceTo(route[i])<.001);
      assert(uv.getX(n+1)>0&&uv.getX(n+2)>0);
      for(let j=n;j<n+4;j++)assert(normal.getY(j)>.9,name+' slope at '+i);
    }
  }
}
