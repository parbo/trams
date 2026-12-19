import assert from 'node:assert/strict';
import {Group,PerspectiveCamera,Vector3,Mesh,BoxGeometry} from 'three';
import {Points} from '../src/points.ts';
import {runningRails} from '../src/rails.ts';
import {Switch} from '../src/switch.ts';

for(const id of ['1386005645','1386002022']){
  const sw=new Switch({path:[{id,distance_m:100}],stops:[{distance_m:0}]},0,true,1);
  const world={
    exterior:true,distanceAlongTrack:92,route:new Group(),
    footView:{yaw:-.63,pitch:.33,zoom:4.7},
    camera:new PerspectiveCamera(65,16/9,.15,2200),
    at:d=>new Vector3(0,0,-d),tangent:()=>new Vector3(0,0,-1),
    aimExterior(target){this.camera.lookAt(target)},
    ribbon(){},
    rails(path,group){
      const geometry=runningRails(path);
      assert.equal(geometry.index.count,12*(sw.site.branch.length-1));
      group.add(new Mesh(geometry));
    },
    box(group,w,h,d,x,y,z){
      const m=new Mesh(new BoxGeometry(w,h,d));m.position.set(x,y,z);group.add(m);
    }
  };
  const points=new Points(world,sw);
  const key=k=>sw.action(k,92,0,true);
  const pose=()=>{
    points.render(world,sw,1/60);
    if(sw.outside)points.walk(world,sw);
    world.camera.updateMatrixWorld();
    const levers=[];
    world.route.traverseVisible(o=>{if(o.name==='Switch lever')levers.push(o)});
    const visible=sw.lever==='socket'||(sw.outside&&world.exterior&&sw.lever==='hand');
    assert.equal(levers.length,visible?1:0);
    if(visible&&world.exterior){
      const centre=levers[0].getWorldPosition(new Vector3()).project(world.camera);
      assert(centre.toArray().every(n=>Math.abs(n)<1));
    }
  };
  key('k');key('l');key('f');pose();
  for(let i=0;i<70;i++){sw.update(i,92,1,.1);pose()}
  key('l');pose();
  world.exterior=false;pose();
  key('l');world.exterior=true;pose();
  key('l');pose();
  for(let i=0;i<70;i++){sw.update(70+i,92,-1,.1);pose()}
  key('f');pose();
  key('l');key('k');pose();
  assert(!sw.outside&&!sw.secured&&sw.aligned);
}
