import assert from 'node:assert/strict';
import {Matrix4,Raycaster,Vector3} from 'three';
import {mappedShelter,shelterFrame} from '../src/shelter.ts';
import {readFileSync} from 'node:fs';
import {Scene,Shape,Vector2} from 'three';
import {Walkers} from '../src/walkers.ts';
import {curvedTrack} from '../src/rails.ts';
import {position} from '../src/traffic.ts';
import {platformFurniture,furnitureLayer} from '../src/monitors.ts';

for(const length of [3.2,7,7.1,13,28,44,50.13]){
  const frame=shelterFrame(length,3.8,2.87);
  const [solid,glass]=frame.children;
  assert.equal(frame.children.length,2);
  const pitch=length/glass.count;
  const matrix=new Matrix4();
  let seats=0;
  for(let i=0;i<solid.count;i++){
    solid.getMatrixAt(i,matrix);
    const [width,height]=new Vector3().setFromMatrixScale(matrix).toArray();
    const centre=new Vector3().setFromMatrixPosition(matrix);
    assert(Math.abs(centre.x)+width/2<=length/2);
    assert(centre.y+height/2<=2.871);
    if(Math.abs(centre.y-.47)<.001){
      seats++;
      assert(width<=2.601);
    }
  }
  assert.equal(seats,glass.count);
  assert(seats>=length/7);
  const ray=new Raycaster();
  for(let i=1;i<glass.count;i++)for(const offset of [-.6,0,.6]){
    ray.set(new Vector3(i*pitch-length/2+offset,1,-4),new Vector3(0,0,1));
    assert.equal(ray.intersectObject(frame).length,0);
  }
  platformFurniture(frame);
  assert(frame.children.every(m=>m.layers.isEnabled(furnitureLayer)&&!m.layers.isEnabled(0)));
}

for(const name of ['inbound','outbound','inbound-full','outbound-full']){
  const load=file=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+file,import.meta.url)));
  const pack=load('route.json'),seen=new Set(pack.hidden_buildings);
  const track=curvedTrack(pack.path.map(p=>[p.distance_m,p.x,p.z,-p.y]));
  const at=d=>position(track,d);
  const scene=new Scene(),walkers=new Walkers(scene);
  const world={pack,at,tangent:d=>at(d+1).sub(at(d-1)).normalize()};
  const ray=new Raycaster();
  ray.layers.set(furnitureLayer);
  ray.far=2;
  let checked=0;
  for(const tile of load('scenery/index.json').chunks)for(const f of load(tile.url).features){
    if(f.tags.shelter_type!=='public_transport'||seen.has(f.id)||f.kind!=='building')continue;
    seen.add(f.id);
    const ring=f.id==='way/1255591331'?f.coordinates[0].map(([x,y])=>[x+.68,y-3.4]):f.coordinates[0];
    const shape=new Shape(ring.map(([x,y])=>new Vector2(x,y)));
    const model=mappedShelter(ring,shape,{pack,at,ground:()=>0},f.tags.height);
    model.updateMatrixWorld();
    const frame=model.children[1];
    for(const stop of pack.stops){
      if(frame.position.distanceTo(at(stop.distance_m))>70)continue;
      checked++;
      for(const error of [-7.5,-4,0,4,7.5]){
        walkers.reset();
        for(let tick=0;tick<=24;tick++){
          const time=tick/2;
          walkers.render(world,stop.distance_m+error,time,{distance:Infinity},'open',time);
          for(const person of scene.children.filter(p=>p.visible)){
            ray.set(person.position.clone().add(new Vector3(0,1.7,0)),new Vector3(0,-1,0));
            assert(!ray.intersectObject(model).length,[name,stop.name,f.id,error,time].join(' '));
          }
        }
      }
      for(let offset=-30;offset<=4;offset+=.25){
        const d=stop.distance_m+offset;
        const right=at(d+1).sub(at(d-1)).cross(new Vector3(0,1,0)).normalize();
        for(const x of [1.25,2.4,3.3,4.2]){
          ray.set(at(d).addScaledVector(right,x).add(new Vector3(0,2.16,0)),new Vector3(0,-1,0));
          assert(!ray.intersectObject(model).length,[name,stop.name,f.id,offset,x].join(' '));
        }
      }
    }
  }
  assert(checked>0);
  console.log(name,checked,'nearby shelters checked');
}
