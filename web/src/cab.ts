import * as T from 'three';
import {furnitureLayer} from './monitors.ts';
import {Windscreen} from './wipers.ts';

export function frameCab(camera:T.PerspectiveCamera,width:number,height:number,cabFov:number|null){
  if(cabFov!==null&&width<height&&width<=950){
    // Fit a square view of the cab between the toolbar and the driving
    // controls. Extend it vertically without cropping the right mirror.
    const fov=cabFov+12;
    if(camera.view?.enabled&&camera.view.width===width&&camera.view.height===height&&camera.fov===fov)return;
    camera.fov=fov;
    const centre=(height-235+60)/2;
    camera.setViewOffset(width,width,0,width/2-centre,width,height);
  }else{
    const fov=cabFov??65;
    if(!camera.view?.enabled&&camera.fov===fov&&camera.aspect===width/height)return;
    camera.aspect=width/height;
    camera.fov=fov;
    camera.clearViewOffset();
  }
}

type Reading={
  speed:number;clock:string;name:string;distance:number;handle:number;
  doors:string;emergency:boolean;secured:boolean;bell:boolean;
};

function box(parent:T.Group,w:number,h:number,d:number,color:string){
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color}));
  parent.add(mesh);
  return mesh;
}

export class Cab {
  root=new T.Group();
  readonly wipers=new Windscreen();
  readonly interior=new T.Scene();
  setback=20;
  fov=80;
  private handle?:T.Object3D;
  private face=document.createElement('canvas');
  private texture=new T.CanvasTexture(this.face);
  private last='';
  private mirror=new T.WebGLRenderTarget(240,400);
  private rear=new T.PerspectiveCamera(54,.6,.07,115);
  private refreshed=-Infinity;
  constructor(){
    this.interior.add(this.root);
    this.root.add(this.wipers.pane);
    this.rear.layers.enable(furnitureLayer);
    this.face.width=1024;
    this.face.height=256;
    this.texture.colorSpace=T.SRGBColorSpace;
    this.texture.generateMipmaps=false;
    this.texture.minFilter=T.LinearFilter;
    const desk=new T.Mesh(new T.PlaneGeometry(1.075,.269),new T.MeshBasicMaterial({map:this.texture}));
    desk.position.set(0,-.49,-.69);
    desk.rotation.x=-.58;
    this.root.add(desk);
    const housing=new T.Group();
    housing.position.set(1.43,.08,-1.77);
    housing.rotation.y=-.54;
    box(housing,.365,.592,.073,'#13232d');
    box(housing,.345,.57,.018,'#56616a').position.z=.04;
    const surface=new T.Mesh(new T.PlaneGeometry(.325,.545),new T.MeshBasicMaterial({map:this.mirror.texture}));
    surface.position.z=.051;
    this.mirror.texture.repeat.x=-1;
    this.mirror.texture.offset.x=1;
    housing.add(surface);
    this.root.add(housing);
  }
  install(room:T.Object3D,handle:T.Object3D){
    this.root.add(room,handle);
    this.handle=handle;
    handle.position.set(-.42,-.544,-.338);
    this.last='';
  }
  place(front:T.Object3D,camera:T.PerspectiveCamera,yaw:number,pitch:number){
    this.root.position.set(0,2.3,-4.24).applyQuaternion(front.quaternion).add(front.position);
    this.root.quaternion.copy(front.quaternion);
    camera.position.copy(this.root.position);
    camera.quaternion.copy(front.quaternion);
    camera.translateZ(this.setback/100);
    camera.rotateY(-yaw);
    camera.rotateX(-pitch);
  }
  // Render after the city with the restored, unjittered camera. Only the
  // outdoor scene has fog, temporal history, bloom and velocity blur.
  draw(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera){
    const clear=renderer.autoClear;
    try{
      renderer.autoClear=false;
      renderer.clearDepth();
      renderer.render(this.interior,camera);
    }finally{renderer.autoClear=clear}
  }
  reflect(renderer:T.WebGLRenderer,scene:T.Scene,clock:number){
    if(clock>=this.refreshed&&clock-this.refreshed<1/12)return;
    this.refreshed=clock;
    // The mirror looks aft along the door side. Render the exterior and
    // boarders, keeping the cab and the mirror itself out of its own feed.
    const rear=this.rear;
    rear.position.set(1.79,.16,-1.77).applyQuaternion(this.root.quaternion).add(this.root.position);
    rear.quaternion.copy(this.root.quaternion);
    rear.rotateY(Math.PI+.095);
    rear.rotateX(-.205);
    this.root.visible=false;
    const target=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(this.mirror);
      renderer.render(scene,rear);
    }finally{
      renderer.setRenderTarget(target);
      this.root.visible=true;
    }
  }
  update(s:Reading){
    const key=[s.speed,s.clock,s.name,s.distance,s.handle,s.doors,s.emergency,s.secured,s.bell].join('/');
    if(this.last===key)return;
    this.last=key;
    if(this.handle)this.handle.rotation.x=(s.emergency?5:-s.handle)*.126;
    const c=this.face.getContext('2d')!;
    const text=(value:string,x:number,y:number,px:number,colour:string,width=500)=>{
      c.fillStyle=colour;c.font='600 '+px+'px system-ui';c.fillText(value,x,y,width);
    };
    c.fillStyle='#192832';c.fillRect(0,0,1024,256);
    c.fillStyle='#08141c';c.fillRect(262,14,480,228);
    c.fillStyle='#050e14';c.beginPath();c.arc(130,128,119,0,2*Math.PI);c.fill();
    const white='#eaf4ea',green='#88e9c3',amber='#ffce5d';
    c.textAlign='center';
    for(let i=0;i<=16;i++){
      const angle=Math.PI*(.75+1.5*i/16),x=Math.cos(angle),y=Math.sin(angle);
      c.strokeStyle=i>13?'#ff785f':white;c.lineWidth=i%2?2:4;
      c.beginPath();c.moveTo(130+x*108,128+y*108);
      c.lineTo(130+x*(i%2?102:94),128+y*(i%2?102:94));c.stroke();
      if(i%2===0)text(String(i*5),130+77*x,135+77*y,18,white);
    }
    const a=Math.PI*(.75+1.5*Math.min(s.speed,80)/80);
    c.strokeStyle='#ff6b46';c.lineWidth=6;c.beginPath();c.moveTo(130,128);
    c.lineTo(130+91*Math.cos(a),128+91*Math.sin(a));c.stroke();
    text(String(s.speed),130,187,42,white);text('km/h',130,217,18,white);
    c.textAlign='left';
    c.fillStyle=amber;c.fillRect(284,33,58,47);text('2',301,69,35,'#132634');
    text('LINJE',363,66,23,'#9dacb4');text(s.clock,564,67,30,white);
    text(s.name,284,141,42,white,438);
    text(s.distance+' m',284,210,32,green);
    text(s.emergency?'FAROBROMS':s.secured?'P-BROMS':s.handle<0?'BROMS '+(-s.handle):
      s.handle>0?'PÅDRAG '+s.handle:'NEUTRAL',483,210,31,s.handle<0||s.emergency?amber:white,238);
    for(const [i,[label,active,color]] of ([
      ['DÖRRAR',s.doors!=='closed',amber],
      ['BROMS',s.handle<0||s.doors!=='closed'||s.emergency||s.secured,'#ff836e'],
      ['KLOCKA',s.bell,green]
    ] as const).entries()){
      c.fillStyle=active?color:'#35474d';c.fillRect(779,39+74*i,39,30);
      text(label,840,64+74*i,27,active?white:'#91a3a9');
    }
    this.texture.needsUpdate=true;
  }
}
