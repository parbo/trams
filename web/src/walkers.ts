import * as T from 'three';
import type {World} from './scene';
import type {Crossing} from './crossing';
import {placeCars} from './vehicle.ts';

const up=new T.Vector3(0,1,0);
const coats=['#f29a25','#136c74','#853354','#3c638b','#58633d','#b44931'];
class Walker {
  root=new T.Group();
  head=new T.Group();
  limbs:T.Group[]=[];
  constructor(i:number){
    const coat=coats[i%coats.length],skin=['#d99d79','#8a513d','#f1c09b'][i%3];
    const part=(parent:T.Group,w:number,h:number,d:number,y:number,color:string)=>{
      const mesh=new T.Mesh(new T.SphereGeometry(1,9,7),new T.MeshStandardMaterial({color}));
      mesh.scale.set(w/2,h/2,d/2);
      mesh.position.y=y;
      parent.add(mesh);
      return mesh;
    };
    part(this.root,.49,.79,.33,1.14,coat);
    this.head.position.y=1.48;
    this.root.add(this.head);
    part(this.head,.25,.32,.26,.12,skin);
    part(this.head,.28,.19,.3,.22,'#382b29').position.z=-.025;
    part(this.head,.08,.08,.07,.115,skin).position.z=.13;
    for(const arm of [false,true])for(const side of [-1,1]){
      const joint=new T.Group();
      this.limbs.push(joint);
      this.root.add(joint);
      joint.position.set(side*(arm?.22:.11),arm?1.39:.85,0);
      part(joint,arm?.145:.19,arm?.64:.84,.18,arm?-.25:-.35,arm?coat:'#253246');
      part(joint,.14,.13,arm?.12:.29,arm?-.56:-.78,arm?skin:'#24222a').position.z=arm?0:.05;
    }
    this.root.scale.setScalar(.96+(i%4)*.03);
  }
  pose(world:World,d:number,x:number,angle:number,phase:number,walking:boolean,platform:boolean){
    const dir=world.tangent(d);
    this.root.position.copy(world.at(d)).addScaledVector(dir.clone().cross(up).normalize(),x);
    this.root.position.y+=(platform?.18:.14)+(walking?.042*Math.abs(Math.sin(phase)):0);
    this.root.rotation.y=Math.atan2(dir.x,dir.z)+angle;
    this.stride(phase,walking);
  }
  stride(phase:number,walking:boolean){
    this.limbs.forEach((limb,i)=>limb.rotation.x=(i===0||i===3?1:-1)*(walking?.43*Math.sin(phase):.035));
  }
}

// Car index, door centre in local Z, distance behind the nose.
const doors=[[0,-3.73,1.77],[0,3.14,8.64],[1,0,15.33],[2,-3.65,21.51],[2,3.65,28.81]];
export function transfer(i:number,boarding:boolean,elapsed:number){
  const t=elapsed-(boarding?3.5+i*1.14:i*.36);
  if(boarding?t>=2.7:t<0)return;
  const progress=T.MathUtils.clamp(boarding?2.7-t:t,0,2.7);
  const x=1.13+Math.min(progress,1.9)*1.13;
  const z=Math.max(0,progress-1.6)*(boarding?1:-1);
  return {x,z,y:.18+.39*T.MathUtils.clamp((1.99-x)/.74,0,1),moving:t>=0&&t<2.7};
}

export class Walkers {
  private people=coats.map((_,i)=>new Walker(i));
  private riders=Array.from({length:10},(_,i)=>new Walker(i+2));
  private pedestrians:Walker[]=[];
  private scene:T.Scene;
  private served?:number;
  reset(){this.served=undefined}
  private cars=Array.from({length:3},()=>new T.Object3D());
  constructor(scene:T.Scene){
    this.scene=scene;
    scene.add(...[...this.people,...this.riders].map(p=>p.root));
  }
  render(world:World,front:number,clock:number,crossing:Crossing,phase:string,elapsed:number){
    const paths=world.streetState?.paths??[];
    while(this.pedestrians.length<paths.length){
      const walker=new Walker(this.pedestrians.length+1);
      this.scene.add(walker.root);
      this.pedestrians.push(walker);
    }
    this.pedestrians.forEach((walker,i)=>{
      const path=paths[i];
      walker.root.visible=!!path&&Math.abs(front-path.distance)<220;
      if(!walker.root.visible)return;
      const angle=path.walking?(path.returning?Math.PI/2:-Math.PI/2)+Math.atan(path.slope):
        path.offset<0?-Math.PI*.78:Math.PI*.78;
      walker.pose(world,path.along,path.offset,angle,clock*(path.warned?8.2:6.2),path.walking,false);
      walker.head.rotation.x=path.warned?0:.18;
    });
    const person=this.people[0];
    person.root.visible=Math.abs(front-crossing.distance)<140;
    if(person.root.visible){
      // Local +Z faces forward. Turn back towards the pavement on hearing the bell.
      person.pose(world,crossing.distance,crossing.offset,crossing.warned?
        (crossing.walking?-Math.PI/2:Math.PI-.3):Math.PI/2,clock*6,crossing.walking,false);
      person.head.rotation.x=crossing.warned?0:.48;
    }
    const stop=world.pack.stops.find(s=>Math.abs(s.distance_m-front)<90);
    if(stop&&phase!=='closed')this.served=stop.distance_m;
    const waiting=stop&&phase==='closed'&&this.served!==stop.distance_m;
    const anchor=waiting?stop.distance_m:front;
    if(waiting||phase!=='closed')placeCars(this.cars,anchor,d=>world.at(d));
    this.riders.forEach((rider,n)=>{
      const i=n%5,boarding=n>=5,[car,door,offset]=doors[i];
      if(stop&&!waiting&&phase==='closed')return;
      rider.root.visible=false;
      if(!stop||boarding&&stop===world.pack.stops.at(-1))return;
      const behind=stop.distance_m-anchor+offset;
      if(behind< -2||behind>29)return;
      const step=transfer(i,boarding,phase==='closing'?12:waiting||phase==='opening'?-1:elapsed);
      if(!step)return;
      const body=this.cars[car];
      rider.root.visible=true;
      rider.root.position.set(step.x,step.y,door+step.z).applyQuaternion(body.quaternion).add(body.position);
      const forward=new T.Vector3(0,0,-1).applyQuaternion(body.quaternion);
      rider.root.rotation.y=Math.atan2(forward.x,forward.z)+(step.x>=3.2?0:boarding?Math.PI/2:-Math.PI/2);
      rider.stride(clock*6,step.moving);
    });
    for(let i=1;i<this.people.length;i++){
      const walker=this.people[i];
      walker.root.visible=!!stop;
      if(!stop)continue;
      const t=(clock*(1+i*.054)+i*13)%56;
      walker.pose(world,stop.distance_m-27+Math.min(t,56-t),3.58+i*.12,
        t<28?0:Math.PI,t*5.5,true,true);
    }
  }
}
