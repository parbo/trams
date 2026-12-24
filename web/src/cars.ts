import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {position,type Timetable} from './traffic.ts';
import type {Pack} from './scene';

type Lane={path:Timetable['path'];length:number;speed:number;seed:number;bridge?:boolean};
type Car={lane:Lane;distance:number;speed:number;point:T.Vector3;paint:number};
function heading(lane:Lane,d:number){
  return position(lane.path,d+1.6).sub(position(lane.path,d-1.6)).normalize();
}

// Intersect the two local directions in the road plane. The nearer car
// clears first. A stable lane order breaks ties at simultaneous arrivals.
function crossingLimit(car:Car,others:Car[]){
  let limit=Infinity;
  const a=heading(car.lane,car.distance);
  for(const other of others){
    if(other===car||other.point.distanceToSquared(car.point)>28**2)continue;
    const b=heading(other.lane,other.distance);
    const det=a.x*b.z-a.z*b.x;
    if(Math.abs(det)<.55)continue;
    const x=other.point.x-car.point.x,z=other.point.z-car.point.z;
    const u=(x*b.z-z*b.x)/det,v=(x*a.z-z*a.x)/det;
    const clearance=4/Math.abs(det);
    if(u<0||u>20||v< -clearance||v>20)continue;
    if(car.distance+u>car.lane.length+2||other.distance+v>other.lane.length+2)continue;
    if(Math.abs(car.point.y+a.y*u-other.point.y-b.y*v)>2.5)continue;
    if(v<u||v===u&&(other.lane.seed<car.lane.seed||
        other.lane.seed===car.lane.seed&&others.indexOf(other)<others.indexOf(car)))
      limit=Math.min(limit,Math.sqrt(7*Math.max(0,u-clearance)));
  }
  return limit;
}
const capacity=80;
const palette=[0xd9dfe2,0x405778,0xb63b35,0x383c41,0xb6b8b2,0x2d655c,0x7d848a];
const key=(x:number,z:number)=>Math.floor(x/16)+','+Math.floor(z/16);

// Local forward is -Z. Keep coloured bodywork and fixed trim in two draws.
function models(){
  const shell:T.BufferGeometry[]=[],trim:T.BufferGeometry[]=[];
  function part(g:T.BufferGeometry,x:number,y:number,z:number,color?:number){
    g.translate(x,y,z);
    if(color===undefined){shell.push(g);return}
    const c=new T.Color(color),n=g.attributes.position.count;
    const rgb=new T.BufferAttribute(new Float32Array(3*n),3);
    for(let i=0;i<n;i++)rgb.setXYZ(i,c.r,c.g,c.b);
    g.setAttribute('color',rgb);
    trim.push(g);
  }
  part(new T.BoxGeometry(1.79,.66,4.35),0,.62,0);
  part(new T.BoxGeometry(1.5,.1,2.1),0,1.46,.27);
  const cabin=new T.BoxGeometry(1.72,.52,3.04);
  const p=cabin.attributes.position;
  for(let i=0;i<p.count;i++)if(p.getY(i)>0)p.setXYZ(i,p.getX(i)*.85,p.getY(i),p.getZ(i)*.68+.17);
  part(cabin,0,1.19,.1,0x243945);
  for(const side of [-1,1]){
    part(new T.BoxGeometry(.09,.55,.13).rotateZ(side*.23),side*.81,1.19,.18);
    part(new T.BoxGeometry(.43,.16,.05),side*.59,.78,-2.18,0xffedc4);
    part(new T.BoxGeometry(.46,.19,.05),side*.59,.76,2.18,0xb62220);
    for(const z of [-1.4,1.4]){
      part(new T.CylinderGeometry(.325,.325,.22,10).rotateZ(Math.PI/2),side*.82,.33,z,0x202327);
      part(new T.CylinderGeometry(.19,.19,.03,8).rotateZ(Math.PI/2),side*.94,.33,z,0xadb4b5);
    }
  }
  const body=new T.InstancedMesh(mergeGeometries(shell),new T.MeshStandardMaterial(),capacity);
  const detail=new T.InstancedMesh(mergeGeometries(trim),new T.MeshStandardMaterial({vertexColors:true}),capacity);
  detail.material.name='car-trim';
  for(const mesh of [body,detail]){mesh.frustumCulled=false;mesh.count=0}
  return [body,detail];
}

export class RoadTraffic{
  readonly meshes=models();
  readonly roads=new Map<string,Lane[]>();
  private links=new Map<Lane,Lane>();
  private incoming=new Set<Lane>();
  private changed=false;
  cars:Car[]=[];
  private rails=new Map<string,T.Vector3[]>();
  private last?:number;
  private bridgeActive=false;
  private pose=new T.Object3D();
  // Mix tyre noise by listener side. Sum energy so a queue of moving
  // vehicles doesn't overwhelm the bell or announcements.
  roadNoise(camera:T.Camera){
    const right=new T.Vector3(1,0,0).applyQuaternion(camera.quaternion);
    const delta=new T.Vector3();
    let leftPower=0,rightPower=0;
    for(const car of this.cars){
      delta.subVectors(car.point,camera.position);
      delta.y+=.3;
      const range=delta.length();
      if(range>=65||car.speed<=0)continue;
      const pan=T.MathUtils.clamp(delta.dot(right)/Math.max(1,range),-1,1);
      const amplitude=Math.min(1,car.speed/12)*(1-range/65)/(1+range/9);
      leftPower+=amplitude**2*(1-pan)/2;
      rightPower+=amplitude**2*(1+pan)/2;
    }
    return [Math.tanh(Math.sqrt(leftPower)),Math.tanh(Math.sqrt(rightPower))] as const;
  }
  restart(){
    this.bridgeActive=false;
    this.cars=[];
    this.last=undefined;
    for(const mesh of this.meshes)mesh.count=0;
  }
  reset(pack:Pack,data:Timetable){
    this.restart();
    this.roads.clear();
    this.links.clear();
    this.incoming.clear();
    this.rails.clear();
    const add=(x:number,y:number,z:number)=>{
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        const k=key(x+i*16,z+j*16);
        if(!this.rails.has(k))this.rails.set(k,[]);
        this.rails.get(k)!.push(new T.Vector3(x,y,z));
      }
    };
    const track=(points:T.Vector3[])=>{
      points.forEach((v,i)=>{
        const a=points[i-1]??v,n=Math.max(1,Math.ceil(a.distanceTo(v)/3));
        for(let j=1;j<=n;j++){
          const p=a.clone().lerp(v,j/n);
          add(p.x,p.y,p.z);
        }
      });
    };
    track(pack.path.map(p=>new T.Vector3(p.x,p.z,-p.y)));
    for(const path of [data.path,data.branch.path])track(path.map(([,x,y,z])=>new T.Vector3(x,y,z)));
    if(data.bridgeRoads){
      this.roads.set('Hisingsbron',data.bridgeRoads.map((points,i)=>{
        let length=0;
        const path:Lane['path']=points.map(([x,y,z],j)=>{
          if(j)length+=Math.hypot(x-points[j-1][0],z-points[j-1][2]);
          return [length,x,y,z];
        });
        return {path,length,speed:12+i,seed:83+i*54,bridge:true};
      }));
      this.changed=true;
    }
  }
  add(id:string,mesh:T.Mesh,tags:Record<string,string>){
    if(!/^(primary|secondary|tertiary|residential|unclassified|trunk|motorway)(_link)?$/.test(tags.highway)
      ||tags.embedded_rails||tags.railway||tags.junction||tags.tunnel||tags['bus:lanes']
      ||[tags.access,tags.motor_vehicle,tags.vehicle,tags.motorcar].some(v=>v&&!['yes','permissive'].includes(v)))return;
    const pos=mesh.geometry.attributes.position;
    const lanes:Lane[]=[];
    const one=['yes','1','true','-1'].includes(tags.oneway)||tags.highway==='motorway';
    if(['vehicle:lanes','psv:lanes'].some(k=>tags[k]?.includes('designated')))return;
    for(const dir of tags.oneway==='-1'?[-1]:one?[1]:[1,-1]){
      let path:Lane['path']=[],length=0;
      const finish=()=>{
        if(length>=18)lanes.push({path,length,speed:Math.min(13,(Number(tags.maxspeed)||30)/3.6),
          seed:(Number(id.split('/')[1])*37+lanes.length*211)%997});
        path=[];length=0;
      };
      // The road mesh has left edge, centre and right edge in every row.
      for(let i=dir>0?1:pos.count-2;i>0&&i<pos.count;i+=dir*3){
        const p=new T.Vector3().fromBufferAttribute(pos,i);
        const edge=new T.Vector3().fromBufferAttribute(pos,i+dir);
        const half=p.distanceTo(edge);
        if(half<(one?1.35:2.55)){finish();continue}
        p.lerp(edge,one&&half<2.6?0:1-1.5/half);
        if(this.rails.get(key(p.x,p.z))?.some(r=>r.distanceToSquared(p)<36)){finish();continue}
        const prev=path.at(-1);
        if(prev){
          const step=Math.hypot(p.x-prev[1],p.z-prev[3]);
          if(step<.05)continue;
          if(Math.abs(p.y-prev[2])>step*.18)finish();
          else length+=step;
        }
        path.push([length,p.x,p.y,p.z]);
      }
      finish();
    }
    if(lanes.length){
      this.roads.set(id,lanes);
      this.changed=true;
    }
  }
  remove(id:string){
    const lanes=this.roads.get(id);
    if(lanes)this.cars=this.cars.filter(c=>!lanes.includes(c.lane));
    if(this.roads.delete(id))this.changed=true;
  }
  private connect(){
    this.changed=false;
    this.links.clear();
    this.incoming.clear();
    const starts=new Map<string,Lane[]>();
    for(const lanes of this.roads.values())for(const lane of lanes){
      const [,x,,z]=lane.path[0],k=key(x,z);
      if(!starts.has(k))starts.set(k,[]);
      starts.get(k)!.push(lane);
    }
    for(const lanes of this.roads.values())for(const lane of lanes){
      const end=position(lane.path,lane.length);
      const dir=end.clone().sub(position(lane.path,lane.length-3)).normalize();
      let best=.8,next:Lane|undefined;
      const keys=new Set<string>();
      for(const dx of [-1.4,1.4])for(const dz of [-1.4,1.4])keys.add(key(end.x+dx,end.z+dz));
      for(const k of keys)for(const other of starts.get(k)??[]){
        const [,x,y,z]=other.path[0];
        if(other===lane||Math.hypot(end.x-x,end.z-z,end.y-y)>1.4)continue;
        const score=position(other.path,3).sub(end).normalize().dot(dir);
        if(score>best){best=score;next=other}
      }
      if(next){
        this.links.set(lane,next);
        this.incoming.add(next);
      }
    }
  }
  // Measure along the lane so bends and adjacent oncoming cars don't
  // distort the gap. Look through joins even on short street segments.
  private followingLimit(car:Car){
    let lane:Lane|undefined=car.lane,offset=-car.distance,limit=Infinity;
    while(lane&&offset<40){
      for(const leader of this.cars){
        if(leader===car||leader.lane!==lane)continue;
        const gap=offset+leader.distance;
        if(gap<=0)continue;
        // Six metres centre to centre at rest, one second at speed.
        // Also allow for braking at 3.5 m/s² if the queue stops.
        const room=Math.max(0,gap-6);
        limit=Math.min(limit,room,Math.sqrt(leader.speed**2+7*room));
      }
      offset+=lane.length;
      lane=this.links.get(lane);
    }
    return limit;
  }
  render(clock:number,player:T.Vector3,bridgeVisible=false){
    const last=this.last;
    if(last===clock)return;
    if(this.changed)this.connect();
    const dt=last===undefined?0:Math.min(1,Math.max(0,clock-last));
    this.last=clock;
    const free=(p:T.Vector3,self?:Car)=>!this.cars.some(c=>{
      if(c===self||Math.abs(c.point.y-p.y)>2.5||c.point.distanceToSquared(p)>=5.2**2)return false;
      if(!self)return true;
      const dir=heading(c.lane,c.distance);
      return Math.abs((p.x-c.point.x)*dir.z-(p.z-c.point.z)*dir.x)<2.35;
    });
    // Both entrances lie outside the ordinary spawn radius at midspan.
    // Populate the entire deck once, then feed cars from its ends.
    const bridge=this.roads.get('Hisingsbron');
    const active=!!(bridgeVisible&&bridge&&position(bridge[0].path,440).distanceToSquared(player)<850**2);
    if(active&&!this.bridgeActive&&bridge){
      for(const lane of bridge){
        const period=13+lane.seed%12;
        for(let d=2.3+((clock+lane.seed)%period)*lane.speed;d<lane.length-2.3;d+=period*lane.speed){
          const point=position(lane.path,d);
          if(this.cars.length<capacity&&free(point))
            this.cars.push({lane,point,distance:d,speed:lane.speed,paint:palette[(lane.seed+Math.floor(d/period))%palette.length]});
        }
      }
    }
    this.bridgeActive=active;
    for(const lanes of this.roads.values())for(const lane of lanes){
      if(this.cars.length>=capacity)break;
      if(lane.bridge&&!active)continue;
      const period=13+lane.seed%12,phase=(clock+lane.seed)%period;
      const distance=2.3+phase*lane.speed;
      if(distance>lane.length-2.3||last!==undefined&&phase>=dt)continue;
      const point=position(lane.path,distance);
      if(last!==undefined&&this.incoming.has(lane)&&point.distanceToSquared(player)<270**2)continue;
      if((!lane.bridge&&point.distanceToSquared(player)>310**2)||!free(point))continue;
      const candidate={lane,point,distance,speed:lane.speed,paint:palette[lane.seed%palette.length]};
      if(this.followingLimit(candidate)<candidate.speed)continue;
      this.cars.push(candidate);
    }
    const steps=Math.max(1,Math.ceil(dt*10)),step=dt/steps;
    for(let i=0;i<steps;i++)this.cars=this.cars.filter(car=>{
      let lane=car.lane;
      if(car.lane.bridge?!active:car.point.distanceToSquared(player)>355**2)return false;
      car.speed=Math.min(lane.speed,car.speed+step*2,crossingLimit(car,this.cars),this.followingLimit(car));
      let d=car.distance+step*car.speed;
      if(d>lane.length){
        d-=lane.length;
        const next=this.links.get(lane);
        if(!next)return false;
        lane=next;
      }
      const point=position(lane.path,d);
      if(free(point,car)){
        car.lane=lane;car.distance=d;car.point=point;
      }else car.speed=0;
      return true;
    });
    const [body]=this.meshes;
    this.cars.forEach((car,count)=>{
      const ahead=position(car.lane.path,car.distance+1.6);
      const behind=position(car.lane.path,car.distance-1.6);
      this.pose.position.copy(car.point);
      this.pose.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(behind,ahead,T.Object3D.DEFAULT_UP));
      this.pose.updateMatrix();
      body.setColorAt(count,new T.Color(car.paint));
      for(const mesh of this.meshes)mesh.setMatrixAt(count,this.pose.matrix);
    });
    for(const mesh of this.meshes){
      mesh.count=this.cars.length;
      mesh.instanceMatrix.needsUpdate=true;
    }
    if(body.instanceColor)body.instanceColor.needsUpdate=true;
  }
}
