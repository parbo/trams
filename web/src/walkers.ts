import * as T from 'three';
import type {World} from './scene';
import type {Crossing} from './crossing';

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
    this.limbs.forEach((limb,i)=>limb.rotation.x=(i===0||i===3?1:-1)*(walking?.43*Math.sin(phase):.035));
  }
}

export class Walkers {
  private people=coats.map((_,i)=>new Walker(i));
  constructor(scene:T.Scene){scene.add(...this.people.map(p=>p.root))}
  render(world:World,front:number,clock:number,crossing:Crossing){
    const person=this.people[0];
    person.root.visible=Math.abs(front-crossing.distance)<140;
    if(person.root.visible){
      // Local +Z faces forward. Turn back towards the pavement on hearing the bell.
      person.pose(world,crossing.distance,crossing.offset,crossing.warned?
        (crossing.walking?-Math.PI/2:Math.PI-.3):Math.PI/2,clock*6,crossing.walking,false);
      person.head.rotation.x=crossing.warned?0:.48;
    }
    const stop=world.pack.stops.find(s=>Math.abs(s.distance_m-front)<90);
    for(let i=1;i<this.people.length;i++){
      const walker=this.people[i];
      walker.root.visible=!!stop;
      if(!stop)continue;
      const t=(clock*(1+i*.054)+i*13)%56;
      walker.pose(world,stop.distance_m-27+Math.min(t,56-t),2+i*.38,
        t<28?0:Math.PI,t*5.5,true,true);
    }
  }
}
