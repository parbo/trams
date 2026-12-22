import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3} from 'three';
import {curvedTrack,runningRails} from '../src/rails.ts';
import {position as sample} from '../src/traffic.ts';

for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const load=file=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+file+'.json',import.meta.url)));
  const {path,branch}=load('traffic');
  const line=load('route').path.map(p=>[p.distance_m,p.x,p.z,-p.y]);
  const points=rows=>rows.map(([,x,y,z])=>new Vector3(x,y,z));
  for(const original of [line,path,branch.path]){
    const curved=original===branch.path?original:curvedTrack(original);
    for(const [d,x,y,z] of original)
      assert(sample(curved,d).distanceTo(new Vector3(x,y,z))<1e-6);
    for(const [d,x,y,z] of curved){
      const before=sample(original,d);
      assert(Math.abs(before.y-y)<1e-6);
      assert(before.distanceTo(new Vector3(x,y,z))<=.140001);
    }
    if(original===line&&!name.endsWith('full')){
      const centre=name==='inbound'?1188:1664;
      function sharpest(rows){
        const angles=[];
        for(let i=1;i<rows.length-1;i++){
          if(Math.abs(rows[i][0]-centre)>12)continue;
          const [a,b,c]=points(rows.slice(i-1,i+2));
          angles.push(b.clone().sub(a).angleTo(c.sub(b))*180/Math.PI);
        }
        return Math.max(...angles);
      }
      console.log(name,sharpest(original),sharpest(curved));
      assert(sharpest(curved)<sharpest(original)*.75);
    }
    const route=points(curved);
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
