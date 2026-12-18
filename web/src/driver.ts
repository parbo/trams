import * as T from 'three';
import type {World} from './scene';
import type {Switch} from './switch';

const up=new T.Vector3(0,1,0);
const navy='#16324b',trousers='#25394a',boot='#17212a',skin='#c98e6b';
const vest='#f7c933',stripe='#eff5dc';

function oval(parent:T.Group,color:string,x:number,y:number,z:number,w:number,h:number,d:number){
  const mesh=new T.Mesh(new T.SphereGeometry(1,16,10),new T.MeshStandardMaterial({color}));
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  parent.add(mesh);
  return mesh;
}

function segment(parent:T.Group,color:string,radius:number){
  const mesh=new T.Mesh(new T.CylinderGeometry(radius,radius*.92,1,12),new T.MeshStandardMaterial({color}));
  parent.add(mesh);
  return (a:T.Vector3,b:T.Vector3)=>{
    mesh.position.lerpVectors(a,b,.5);
    mesh.scale.y=a.distanceTo(b);
    mesh.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());
  };
}

function limb(root:T.Group,arm:boolean,side:number){
  const colour=arm?navy:trousers,r=arm?.075:.097;
  const upper=segment(root,colour,r),lower=segment(root,colour,r*.9);
  const joint=oval(root,colour,0,0,0,r,r,r);
  const end=arm?oval(root,skin,0,0,0,.063,.078,.068):oval(root,boot,0,0,0,.093,.075,.161);
  return (phase:number,bob:number,grip?:T.Vector3,lift=0)=>{
    const start=new T.Vector3(side*(arm?.21:.109),(arm?1.39:.88)+bob,0);
    const swing=side*phase;
    const finish=grip??(arm?new T.Vector3(side*.279,.87+bob,-.06+swing*.2):
      new T.Vector3(side*.11,.08+.11*Math.max(0,side*lift),-swing*.31));
    const mid=start.clone().lerp(finish,.5);
    const bend=Math.sqrt(Math.max(.001,(arm?.305:.402)**2-start.distanceToSquared(finish)/4));
    if(arm){
      // Keep the elbows outside the vest when gripping the lever two-handed.
      mid.x+=side*(.06+(grip?bend*.62:0));
      mid.z+=bend*(grip?.18:.63);
      mid.y-=bend*.8;
    }else mid.z-=bend;
    upper(start,mid);lower(mid,finish);
    joint.position.copy(mid);
    end.position.copy(finish);
    if(!arm)end.position.z-=.051;
  };
}

export class Driver {
  root=new T.Group();
  private torso=new T.Group();
  private limbs=[-1,1].map(side=>({side,arm:limb(this.root,true,side),leg:limb(this.root,false,side)}));
  private last=0;
  private returning=false;
  constructor(){
    const body=this.torso;
    this.root.add(body);
    oval(body,trousers,0,.91,0,.215,.157,.157);
    oval(body,navy,0,1.21,0,.219,.325,.155);
    const jacket=new T.Mesh(new T.CylinderGeometry(.247,.222,.51,20),new T.MeshStandardMaterial({color:vest}));
    jacket.scale.z=.72;jacket.position.y=1.195;body.add(jacket);
    for(const y of [1.05,1.16]){
      const band=new T.Mesh(new T.CylinderGeometry(.242,.24,.048,20),new T.MeshStandardMaterial({color:stripe}));
      band.scale.z=.74;band.position.y=y;body.add(band);
    }
    for(const side of [-1,1]){
      for(const face of [-1,1]){
        const tape=new T.Mesh(new T.BoxGeometry(.046,.27,.026),new T.MeshStandardMaterial({color:stripe}));
        tape.position.set(side*.122,1.31,face*.151);body.add(tape);
      }
      oval(body,navy,side*.208,1.38,0,.092,.1,.099);
      oval(body,skin,side*.126,1.613,0,.023,.039,.025);
      oval(body,boot,side*.048,1.635,-.123,.013,.012,.014);
    }
    oval(body,skin,0,1.525,0,.087,.11,.08);
    oval(body,skin,0,1.622,0,.13,.159,.139);
    oval(body,skin,0,1.61,-.139,.024,.021,.022);
    oval(body,'#4a352a',0,1.656,.055,.134,.119,.105);
    oval(body,navy,0,1.74,0,.153,.094,.164);
    oval(body,navy,0,1.714,-.127,.142,.019,.113);
    oval(body,vest,0,1.756,-.163,.031,.023,.007);
    const shadow=new T.Mesh(new T.CircleGeometry(.37,20),
      new T.MeshBasicMaterial({color:'#162331',transparent:true,opacity:.26,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2;shadow.position.y=.006;this.root.add(shadow);
  }
  pose(world:World,sw:Switch,lever:T.Group,dt:number){
    const delta=sw.walked-this.last;
    if(!sw.outside||sw.atDoor)this.returning=false;
    else if(delta!==0)this.returning=delta<0;
    this.last=sw.walked;
    this.root.visible=sw.outside&&world.exterior;
    if(!this.root.visible)return;
    const d=sw.footPosition,dir=world.tangent(d);
    const right=dir.clone().cross(up).normalize();
    this.root.position.copy(world.at(d)).addScaledVector(right,sw.atPoints?2.04:2.18);
    this.root.position.y-=.095;
    const yaw=Math.atan2(-dir.x,-dir.z)+(sw.atPoints?Math.PI/2:this.returning?Math.PI:0);
    const target=new T.Quaternion().setFromAxisAngle(up,yaw);
    if(sw.atDoor||sw.atPoints)this.root.quaternion.copy(target);
    else this.root.quaternion.rotateTowards(target,dt*9);
    const walking=Math.abs(delta)>.00001&&!sw.atDoor&&!sw.atPoints;
    const phase=walking?Math.sin(sw.walked*4.65):0;
    const bob=walking?.036*Math.abs(phase):0;
    this.torso.position.y=bob;
    const hand=new T.Vector3(.328,1.033+bob,-.238);
    if(sw.lever==='hand'){
      if(lever.parent!==this.root)this.root.add(lever);
      lever.rotation.set(-.42,0,-.076);
      lever.position.copy(hand).sub(new T.Vector3(0,1,0).applyQuaternion(lever.quaternion));
    }
    for(const {arm,leg,side} of this.limbs){
      let grip=sw.lever==='hand'&&side===1?hand:undefined;
      if(sw.lever==='socket'){
        grip=this.root.worldToLocal(lever.localToWorld(new T.Vector3(0,side===1?1.13:.993,0)));
      }
      leg(phase,bob,undefined,walking?Math.cos(sw.walked*4.65):0);
      arm(phase,bob,grip);
    }
  }
}
