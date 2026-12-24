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
// Last alighter clears at 4.14 s. Even a second rider at door four
// finishes at 11.95 s, before the minimum 12 s dwell expires.
const boardAt=(i:number)=>4.25+i*.75;
const onPlatform=(behind:number)=>behind>=-2&&behind<=29.1;
// Leave space at the rear edge for the angle between the car and curved platform.
const platformStep=(z:number,behind:number)=>Math.min(z,29.52-behind);
export function transfer(i:number,boarding:boolean,elapsed:number){
  const t=elapsed-(boarding?boardAt(i):i*.36);
  if(boarding?t>=2.7:t<0)return;
  const progress=T.MathUtils.clamp(boarding?2.7-t:t,0,2.7);
  // Keep the doorway path straight across the threshold. On the platform,
  // alighters turn into the inner lane while boarders queue farther out.
  const threshold=1.13+Math.min(progress,1.6)*1.13;
  // The tail swings out beyond the track tangent at Axel Dahlströms Torg.
  const lane=boarding?(i===4?.59:.83):.09;
  const x=threshold+T.MathUtils.clamp((progress-1.6)/.9,0,1)*lane;
  const z=Math.max(0,progress-1.6)*(boarding?1:-1);
  return {x,z,y:.18+.39*T.MathUtils.clamp((1.99-x)/.74,0,1),moving:t>=0&&t<2.7};
}

// Keep the queue in platform order. At either stopping tolerance a pair
// may share the end door, with the second rider waiting one transfer cycle.
function boardingPlan(error:number){
  const usable=doors.filter(([, ,offset])=>onPlatform(offset-error));
  let previous:number[]|undefined,last=0;
  return doors.map(([, ,offset],i)=>{
    const door=usable.reduce((a,b)=>Math.abs(a[2]-error-offset)<=Math.abs(b[2]-error-offset)?a:b);
    const queued=door===previous;
    const start=queued?last+2.75:boardAt(i);
    previous=door;
    last=start;
    return {door,start,queued};
  });
}

export class Walkers {
  private people=coats.map((_,i)=>new Walker(i));
  private riders=Array.from({length:10},(_,i)=>new Walker(i+2));
  private pedestrians:Walker[]=[];
  get visibleRoots(){return [...this.people,...this.riders,...this.pedestrians].map(p=>p.root)}
  private scene:T.Scene;
  private served?:number;
  reset(){this.served=undefined}
  private cars=Array.from({length:3},()=>new T.Object3D());
  private platformCars=Array.from({length:3},()=>new T.Object3D());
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
      walker.pose(world,path.along,path.offset,angle,(path.offset-path.left)*4,path.walking,false);
      walker.head.rotation.x=path.warned?0:.18;
    });
    const person=this.people[0];
    person.root.visible=Math.abs(front-crossing.distance)<140;
    if(person.root.visible){
      const t=crossing.warnedAt===undefined?0:clock-crossing.warnedAt;
      const ease=T.MathUtils.smoothstep;
      const look=ease(t,0,.2);
      const acknowledge=ease(t,.06,.36)*(1-ease(t,1,1.42));
      // Face the driver first, then turn towards the kerb if already
      // in the crossing. Look back once both feet reach the pavement.
      const driver=Math.PI-.3;
      const retreat=ease(t,.15,.46)*(1-ease(crossing.offset,3,3.6));
      const angle=T.MathUtils.lerp(Math.PI/2,driver,ease(t,0,.28))+(1.5*Math.PI-driver)*retreat;
      const moving=crossing.walking&&(!crossing.warned||t>.32);
      person.pose(world,crossing.distance,crossing.offset,angle,(4.2-crossing.offset)*5,moving,false);
      person.head.rotation.x=.48*(1-look);
      person.head.rotation.y=look*T.MathUtils.clamp(driver-angle,-.95,.95);
      // Swing forward in profile so the raised hand clears the head
      // from the driver's viewpoint as the pedestrian turns away.
      const arm=person.limbs[3];
      arm.rotation.x=T.MathUtils.lerp(arm.rotation.x,-2.36,retreat*acknowledge);
      arm.rotation.z=2.42*acknowledge*(1-retreat);
    }
    const stop=world.pack.stops.find(s=>Math.abs(s.distance_m-front)<90);
    if(stop&&phase!=='closed')this.served=stop.distance_m;
    const waiting=stop&&phase==='closed'&&this.served!==stop.distance_m;
    const anchor=waiting?stop.distance_m:front;
    if(waiting||phase!=='closed')placeCars(this.cars,anchor,d=>world.at(d));
    const plan=stop&&phase!=='closed'?boardingPlan(front-stop.distance_m):undefined;
    if(plan&&stop)placeCars(this.platformCars,stop.distance_m,d=>world.at(d));
    this.riders.forEach((rider,n)=>{
      const i=n%5,boarding=n>=5,assignment=boarding?plan?.[i]:undefined;
      const [car,door,offset]=assignment?.door??doors[i];
      if(stop&&!waiting&&phase==='closed')return;
      rider.root.visible=false;
      if(!stop||boarding&&stop===world.pack.stops.at(-1))return;
      const behind=stop.distance_m-anchor+offset;
      if(!onPlatform(behind))return;
      const time=phase==='closing'?12:waiting||phase==='opening'?-1:elapsed;
      const start=assignment?.start??boardAt(i);
      const step=transfer(i,boarding,time-(start-boardAt(i)));
      if(!step)return;
      const body=this.cars[car];
      // Queue along the platform instead of pushing the second passenger
      // out over the back edge on curves. Step up as the first rider boards.
      const queue=assignment?.queued?T.MathUtils.clamp(start-time,0,1):0;
      rider.root.visible=true;
      rider.root.position.set(step.x,step.y,door+platformStep(step.z+.85*queue,behind)).applyQuaternion(body.quaternion).add(body.position);
      if(assignment&&time<start){
        const [from,z]=doors[i],origin=this.platformCars[from];
        const wait=transfer(i,true,-1)!;
        const source=new T.Vector3(wait.x,wait.y,z+platformStep(wait.z,doors[i][2])).applyQuaternion(origin.quaternion).add(origin.position);
        const delta=rider.root.position.clone().sub(source);
        const length=delta.length();
        const progress=Math.min(1,Math.max(0,time)*1.94/Math.max(.01,length));
        if(progress<1&&length>0){
          rider.root.position.lerpVectors(source,rider.root.position,progress);
          rider.root.rotation.y=Math.atan2(delta.x,delta.z);
          rider.stride(clock*6,time>=0);
          return;
        }
      }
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
