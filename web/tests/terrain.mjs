import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Frustum,Matrix4,Object3D,PerspectiveCamera,Raycaster,Vector3} from 'three';
import {platformCamera} from '../src/monitors.ts';
import {placeCars} from '../src/vehicle.ts';
import {position} from '../src/traffic.ts';
import {DistrictGround,Terrain,hillsideBuilding,pavingHeight} from '../src/terrain.ts';
import {shoreline} from '../src/quay.ts';

const box=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];
const shore=shoreline([[box(0,0,10,10),box(3,3,4,4)],[box(10,0,10,10)]],20,10);
assert.equal(shore.edges.size,10,'No wall between adjacent waterways');
assert(!shore.wet(5,5),'Island stays dry');
assert(shore.wet(10,5)&&shore.wet(1,1));
assert(!shore.wet(-1,4)&&!shore.wet(21,4));

const load=path=>JSON.parse(readFileSync(new URL('../public/routes/'+path+'.json',import.meta.url)));
const grid=load('terrain');
for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const pack=load(name+'/route'),traffic=load(name+'/traffic');
  const terrain=new Terrain(grid,pack,traffic);
  if(name.endsWith('-full')){
    const survey=load('sources/southern-ground');
    const district=new DistrictGround(pack,traffic,terrain,survey);
    const read=file=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+file,import.meta.url)));
    const slope=read('scenery/index.json').chunks.flatMap(tile=>read(tile.url).features)
      .find(f=>f.id==='way/28473328').coordinates[0];
    const ground=(x,y)=>district.ground(x,y);
    const lot=hillsideBuilding(slope,10,ground);
    assert.deepEqual(lot,hillsideBuilding([...slope].reverse(),10,ground));
    assert(lot.height>10);
    for(const [x,y] of slope){
      assert(lot.bottom<ground(x,y));
      assert(lot.bottom+lot.height>ground(x,y));
    }
    const land=district.build(terrain);
    const vertex=new Vector3();
    let total=0;
    for(const {geometry:g} of land.children){
      total+=g.index.count/3;
      assert.equal(g.attributes.normal,land.children[0].geometry.attributes.normal);
      for(const index of g.index.array){
        vertex.fromBufferAttribute(g.attributes.position,index);
        assert(g.boundingBox.containsPoint(vertex),'Incorrect tile bounds can hide ground');
      }
    }
    const track=pack.path.map(p=>[p.distance_m,p.x,p.z,-p.y]);
    const cars=[new Object3D(),new Object3D(),new Object3D()];
    const camera=new PerspectiveCamera(65,1.6,2.1,14);
    let worst=0;
    for(const stop of pack.stops){
      placeCars(cars,stop.distance_m,d=>position(track,d));
      for(const [i,car] of cars.entries()){
        platformCamera(camera,car,i);
        camera.updateMatrixWorld();
        const view=new Frustum().setFromProjectionMatrix(
          new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        const visible=land.children.filter(m=>view.intersectsObject(m));
        const triangles=visible.reduce((sum,m)=>sum+m.geometry.index.count/3,0);
        worst=Math.max(worst,triangles);
      }
    }
    assert(worst>0&&worst<total*.15);
    console.log(name,'outer terrain triangles per door view, peak',worst,'of',total);
    const dx=316796.964132-pack.projection.origin_easting,dy=6396385.980401-pack.projection.origin_northing;
    for(const p of pack.path.filter((_,i)=>i%20===0)){
      for(const offset of [-400,400]){
        assert(Number.isFinite(district.ground(p.x+offset,p.y)),name+' missing east/west terrain');
        assert(Number.isFinite(district.ground(p.x,p.y+offset)),name+' missing north/south terrain');
      }
    }
    for(const [x,y] of [[384,1536],[640,1920],[896,1408],[1024,2176]]){
      const [hit]=new Raycaster(new Vector3(dx+x,150,-dy-y),new Vector3(0,-1,0)).intersectObject(land);
      const cm=survey.corridor.find(([i,j])=>i===x/128&&j===y/128)[2][0];
      assert(hit&&Math.abs(hit.point.y+.4-cm/100)<3,'Slottsskogen survey mismatch');
    }
    const road=district.ground(dx-46.5,dy-35.5);
    assert(road>30.8&&road<32,'Guldmyntsgatan must run below the station');
    const terminal=pack.stops.find(s=>s.name==='Axel Dahlströms Torg');
    for(const p of pack.path.filter(p=>Math.abs(p.distance_m-terminal.distance_m)<30))
      assert.equal(p.z,35.96);
    for(const [x,y] of [[-140,0],[0,150],[130,0],[0,-160],[1101,949]]){
      const [hit]=new Raycaster(new Vector3(dx+x,100,-dy-y),new Vector3(0,-1,0)).intersectObject(land);
      assert(hit&&Math.abs(hit.point.y+.4-district.ground(dx+x,dy+y))<.005);
    }
    for(const p of pack.path){
      if(terrain.ground(p.x,p.y)!==undefined)continue;
      assert(district.ground(p.x,p.y)<p.z,name+' outer track clearance');
    }
    for(const stop of pack.stops.filter(s=>['Gropegårdsgatan','Linnéplatsen'].includes(s.name))){
      for(const offset of [-120,120]){
        const x=stop.track_x+offset,y=stop.track_y;
        const [hit]=new Raycaster(new Vector3(x,100,-y),new Vector3(0,-1,0)).intersectObject(land);
        assert(hit&&Math.abs(hit.point.y+.4-district.ground(x,y))<.001);
      }
    }
  }
  const crossing=pack.path.find(p=>p.tags?.railway==='crossing'&&
    Math.abs(p.distance_m-pack.stops.find(s=>s.name==='Brunnsparken').distance_m)<50);
  assert(crossing);
  const {x,y,z}=crossing;
  const square=[[x-5,y-7],[x+5,y-7],[x+5,y+7],[x-5,y+7]];
  assert(pavingHeight(square,z+2,pack.path,traffic.path)<=z-.18);
  assert.equal(pavingHeight(square,z-20,pack.path,traffic.path),z-20);
  const root=terrain.build();
  root.updateMatrixWorld();
  const ray=new Raycaster(),down=new Vector3(0,-1,0);
  const tiles=root.children.filter(o=>o.name!=='Quays');
  const quay=root.getObjectByName('Quays');
  assert(quay.geometry.index.count>5000);
  const faces=quay.geometry.attributes.position;
  for(let i=0;i<faces.count;i+=12){
    for(const [top,bottom] of [[i,i+3],[i+1,i+2]]){
      assert.equal(faces.getX(top),faces.getX(bottom));
      assert.equal(faces.getZ(top),faces.getZ(bottom));
      assert(faces.getY(top)>.5&&faces.getY(bottom)<0);
    }
  }
  assert(tiles.length>40);
  let samples=0;
  const paths=[pack.path.map(p=>[p.x,p.z,-p.y]),
    ...[traffic.path,traffic.branch.path].map(path=>path.map(p=>p.slice(1)))];
  for(const path of paths){
    for(let i=1;i<path.length;i++){
      const start=new Vector3(...path[i-1]),end=new Vector3(...path[i]);
      const right=end.clone().sub(start).cross(new Vector3(0,1,0)).normalize();
      for(let j=0;j<start.distanceTo(end);j+=4){
        const centre=start.clone().lerp(end,j/start.distanceTo(end));
        if(terrain.ground(centre.x,-centre.z)===undefined)continue;
        if(centre.y>15.9&&centre.y<16.1&&name.length<10)
          assert(terrain.ground(centre.x,-centre.z)<0,'Bridge crest should be over water');
        for(const offset of [-.7175,.7175]){
          const point=centre.clone().addScaledVector(right,offset);
          ray.set(point.clone().setY(100),down);
          const [hit]=ray.intersectObjects(tiles.filter(mesh=>{
            const {min,max}=mesh.geometry.boundingBox;
            return point.x>=min.x&&point.x<=max.x&&point.z>=min.z&&point.z<=max.z;
          }));
          assert(hit,name+' missing terrain '+point.toArray());
          assert(hit.point.y<point.y-.1,name+' buried rail '+point.toArray());
          samples++;
        }
      }
    }
  }
  assert(samples>2000);
  console.log(name,samples,'rail clearance probes');
}
