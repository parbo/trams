import * as T from 'three';
import type {World} from './scene';
import type {Switch} from './switch';
import {Driver} from './driver.ts';

const up=new T.Vector3(0,1,0);
export class Points {
  private left=new T.Group();
  private right=new T.Group();
  private cross=new T.Group();
  private blades=new T.Group();
  private lever=new T.Group();
  private socket=new T.Group();
  private driver=new Driver();
  constructor(world:World,sw:Switch){
    const root=new T.Group(),d=sw.distance;
    root.position.copy(world.at(d));
    const dir=world.at(d).sub(world.at(d-3)).setY(0).normalize();
    root.quaternion.setFromUnitVectors(new T.Vector3(0,0,-1),dir);
    world.route.add(root);
    const branch=sw.site.branch.map(([x,z])=>new T.Vector3(x,world.at(d+z).y-root.position.y,-z));
    world.ribbon(branch.map(p=>p.clone().addScaledVector(up,-.13)),3,'#8e9491',root);
    for(const side of [-1,1]){
      world.ribbon(branch.map(p=>p.clone().addScaledVector(up,.025)),.065,'#dce4e5',root,side*.7175);
      world.box(this.blades,.075,.07,3,side*.61,.065,-1.5,'#48555b');
    }
    root.add(this.blades,this.socket);
    world.route.add(this.driver.root);
    world.box(root,.46,.18,.38,1.58,.08,0,'#444a4d');
    world.box(root,.21,.03,.13,1.58,.18,0,'#191f21');
    this.socket.position.set(1.58,.18,0);
    this.socket.add(this.lever);
    this.lever.name='Switch lever';
    world.box(this.lever,.05,1.14,.055,0,.57,0,'#f1ae28');
    world.box(this.lever,.065,.28,.07,0,1.08,0,'#272e34');
    const post=new T.Group();
    post.position.set(2.35,0,-1.6);
    root.add(post);
    world.box(post,.09,2.4,.09,0,1.2,0,'#324048');
    world.box(post,.79,.69,.15,0,2.4,0,'#11191e');
    // Göteborg TRI §2.8.2.3. The X stays lit while the blades are unlocked.
    const stroke=(group:T.Group,x:number,y:number,length:number,angle:number)=>{
      const m=new T.Mesh(new T.BoxGeometry(.074,length,.02),new T.MeshBasicMaterial({color:'#ffad10'}));
      m.rotation.z=angle;m.position.set(x,2.4+y,.09);group.add(m);
    };
    for(const side of [-1,1]){
      const group=side===1?this.right:this.left;
      stroke(group,-side*.12,-.17,.16,0);
      stroke(group,side*.04,.056,.47,-side*.79);
      stroke(this.cross,0,0,.63,side*.93);
    }
    post.add(this.left,this.right,this.cross);
  }
  render(world:World,sw:Switch,dt:number){
    this.left.visible=sw.confirmed==='left';
    this.right.visible=sw.confirmed==='right';
    this.cross.visible=sw.confirmed===null;
    this.blades.rotation.y=sw.confirmed===null?0:sw.confirmed==='right'?-.11:.11;
    this.lever.visible=sw.lever==='socket'||(sw.outside&&world.exterior&&sw.lever==='hand');
    if(sw.lever==='socket'){
      if(this.lever.parent!==this.socket)this.socket.add(this.lever);
      this.lever.position.set(0,0,0);
      this.lever.rotation.set(0,0,sw.aligned?.185:-.185);
    }
    this.driver.pose(world,sw,this.lever,dt);
  }
  walk(world:World,sw:Switch){
    const d=sw.footPosition,dir=world.tangent(d);
    const right=dir.clone().cross(up).normalize();
    const camera=world.camera;
    if(world.exterior){
      const {pitch,zoom}=world.footView;
      const yaw=world.footView.yaw+1.12*(1-T.MathUtils.smoothstep(sw.distance-d,.5,5));
      const target=this.driver.root.position.clone().addScaledVector(up,1.08)
        .addScaledVector(right,-.4).addScaledVector(dir,.52);
      const radius=zoom*Math.cos(pitch);
      camera.position.copy(target).addScaledVector(dir,-radius*Math.cos(yaw))
        .addScaledVector(right,-radius*Math.sin(yaw)).addScaledVector(up,zoom*Math.sin(pitch));
      // Avoid placing the orbit camera inside the stationary cab at the door.
      const relative=camera.position.clone().sub(world.at(world.distanceAlongTrack));
      const lateral=relative.dot(right);
      if(relative.dot(dir)<.35&&lateral<1.8)camera.position.addScaledVector(right,1.8-lateral);
      world.aimExterior(target);
      return;
    }
    camera.position.copy(world.at(d)).addScaledVector(right,2.15).addScaledVector(up,1.65);
    camera.position.addScaledVector(dir,-1.35);
    const heading=Math.atan2(dir.x,-dir.z)+world.footView.yaw-(sw.atPoints?.24:0);
    // Look down to find the socket, then up to verify locking.
    const pitch=world.footView.pitch+(sw.atPoints?(sw.lever==='socket'?-.05:.5):0);
    camera.lookAt(camera.position.clone().add(new T.Vector3(Math.sin(heading)*Math.cos(pitch),
      -Math.sin(pitch),-Math.cos(heading)*Math.cos(pitch))));
  }
}
