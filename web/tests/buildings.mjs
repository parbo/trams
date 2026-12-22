import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Raycaster,Texture,Vector3} from 'three';
import {cathedral} from '../src/cathedral.ts';
import {vessel} from '../src/harbour.ts';

for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const load=file=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+file,import.meta.url)));
  const hidden=new Set(load('route.json').hidden_buildings);
  const seen=new Set(),walls=new Map();
  const districts=load('route.json').stops.filter(s=>[
    'Axel Dahlströms Torg','Marklandsgatan','Botaniska Trädgården','Linnéplatsen',
    'Olivedalsgatan','Seminariegatan','Brunnsgatan','Handelshögskolan',
    'Hjalmar Brantingsplatsen','Wieselgrensplatsen','Rambergsvallen','Gropegårdsgatan',
    'Eketrägatan','Sälöfjordsgatan','Vårväderstorget','Mildvädersgatan'
  ].includes(s.name));
  const nearby=new Map(districts.map(s=>[s.name,0]));
  for(const tile of load('scenery/index.json').chunks){
    for(const f of load(tile.url).features){
      if(f.kind!=='building'||hidden.has(f.id)||seen.has(f.id))continue;
      seen.add(f.id);
      if(f.id==='way/1255591331')assert.equal(f.tags.shelter_type,'public_transport');
      for(const stop of districts){
        const [x,y,a,b]=f.bounds;
        if(Math.hypot((x+a)/2-stop.track_x,(y+b)/2-stop.track_y)<250)
          nearby.set(stop.name,nearby.get(stop.name)+1);
      }
      const ring=f.coordinates[0];
      if(['ship','houseboat'].includes(f.tags.building)){
        const ship=vessel(ring,f.id,f.tags.building==='houseboat');
        const bounds=new Box3().setFromObject(ship,true);
        assert(bounds.min.y<0&&bounds.max.y>0);
        if(f.id==='way/108655115')assert(bounds.max.y>=47);
        if(f.tags.building==='houseboat')assert(bounds.max.y<4);
        for(const [x,y] of ring)assert(bounds.clone().expandByScalar(.01).containsPoint(new Vector3(x,0,-y)));
      }
      if(f.id==='way/24059735'){
        const model=cathedral(ring,0,new Texture());
        const bounds=new Box3().setFromObject(model);
        assert(bounds.max.y>40&&bounds.max.y<45);
        const ray=new Raycaster(model.localToWorld(new Vector3(3,34,10)),
          new Vector3(0,0,-1).applyQuaternion(model.quaternion));
        assert(ray.intersectObject(model).length,'Missing wall beside clock');
        const roofAt=(x,z)=>new Raycaster(model.localToWorld(new Vector3(x,25,z)),
          new Vector3(0,-1,0)).intersectObject(model)[0];
        const dome=roofAt(-14.53,-38.7),apse=roofAt(0,-55);
        assert.equal(dome.object.material.color.getHex(),0x52847f);
        assert(dome.point.y>6.5&&dome.point.y<6.9);
        assert.equal(apse.object.material.color.getHex(),0x52847f);
        assert(apse.point.y>16&&apse.point.y<16.3);
        for(let i=-3;i<=3;i++){
          const angle=Math.PI+i*Math.PI/8,s=Math.sin(angle),c=Math.cos(angle);
          for(const [h,u] of [[6,0],[12.52,.46]]){
            const origin=new Vector3(15*s+u*c,h,-47.4+15*c-u*s);
            const probe=new Raycaster(model.localToWorld(origin),
              new Vector3(-s,0,-c).applyQuaternion(model.quaternion),0,4);
            assert.equal(probe.intersectObject(model)[0]?.object.material.color.getHex(),
              0x25383d,'Missing choir glazing at '+i+' / '+h);
          }
        }
        for(const sign of [-1,1]){
          for(const [x,z,dx,dz] of [[sign*25,-29.2,-sign,0],[sign*16.36,-17,0,-1]]){
            const door=new Raycaster(model.localToWorld(new Vector3(x+.6,2,z+.6)),
              new Vector3(dx,0,dz).applyQuaternion(model.quaternion));
            const hit=door.intersectObject(model)[0];
            assert.equal(hit?.object.material.color.getHex(),0x25383d,'Missing transept door');
          }
        }
        assert(model.children.length<=6);
        const stop=load('route.json').stops.find(s=>s.name==='Domkyrkan');
        const platform=new Vector3(stop.track_x,0,-stop.track_y);
        assert(model.worldToLocal(platform).z>60,'West face must face the tracks');
        assert(model.children.some(m=>m.material.map&&m.geometry.attributes.uv.count>40));
      }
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
  assert(seen.has('way/26251811')&&seen.has('way/13704178')&&seen.has('way/24059735'));
  assert(seen.size>750);
  if(name.endsWith('-full')){
    assert.equal(nearby.size,16);
    assert(seen.has('way/1255591331'));
    for(const [stop,count] of nearby)assert(count>=30,name+' '+stop+' has only '+count+' buildings');
  }
  console.log(name,seen.size,'buildings,',hidden.size,'overlays removed');
}
