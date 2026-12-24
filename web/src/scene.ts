import {deckWays,gardenBridge,roadMesh} from './roads';
import {glazePlatinan} from './platinan';
import {Streetscape} from './streetscape';
import {Cab,frameCab} from './cab';
import {DoorMonitors,furnitureLayer,platformFurniture} from './monitors';
import {platformGeometry} from './platform';
import {mappedShelter} from './shelter';
import {lightCity,visibilityRange,Precipitation} from './weather';
import {CityFinish} from './finish';
import {Cinema} from './cinema';
import {RiverReflection} from './river';
import {GroundContact} from './contact';
import {DistrictGround,Terrain,hillsideBuilding,pavingHeight} from './terrain';
import {vessel} from './harbour';
import {curvedTrack,runningRails,steel} from './rails';
import {glasiaren} from './glasiaren';
import {annedal} from './annedal';
import {grove} from './grove';
import {NightLights} from './night';
import {LampSites} from './lampSites';
import {parkFoliage} from './foliage';
import {RoadTraffic} from './cars';
import {gardenHouse} from './gardenHouse';
import {cathedral} from './cathedral';
import {dragLook,ViewGesture,zoomDistance} from './look';
import {Walkers} from './walkers';
import {Street} from './street';
import {Points} from './points';
import type {Switch} from './switch';
import {nearby,position,type Timetable} from './traffic';
import * as T from 'three';
import {surfaceDepth} from './surfaceDepth.ts';
import {stadium,stadiumWays} from './stadium';
import {campus,pedagogen} from './pedagogen';
import {gustavSquare} from './gustav';
import {Vehicle,trackOrientation} from './vehicle';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {scriptedSignal, type SignalState} from './operations';

export type Point = {id:string;x:number;y:number;z:number;distance_m:number;grade:number;tags?:Record<string,string>};
export type Stop = {stop_id:string;name:string;platform_code?:string;distance_m:number;side:string;arrival_s:number;departure_s:number;timepoint:string};
export type Pack = {trees?:number[][];parks?:number[][];projection:{origin_easting:number;origin_northing:number};title:string;trip:{trip_headsign:string};length_m:number;path:Point[];stops:Stop[];ground_reference:{samples:{x:number;y:number;ground_z_m:number}[]}};
type Feature = {id:string;kind:string;geometry:string;coordinates:number[][]|number[][][];height_m:number|null;tags:Record<string,string>};
const up=new T.Vector3(0,1,0);
export class World {
  readonly cinema:Cinema;
  private precipitation=new Precipitation();
  private night=new NightLights();
  readonly setConditions:(time:string,weather:string)=>void;
  renderer:T.WebGLRenderer; scene=new T.Scene(); camera=new T.PerspectiveCamera(65,1,.15,visibilityRange);
  route=new T.Group(); scenery=new T.Group(); tram=new T.Group(); sections:T.Group[]=[];
  pack!:Pack; direction='outbound'; exterior=false; yaw=0; pitch=.12; zoom=34;
  private surfaces=new Streetscape();
  private river=new RiverReflection();
  private terrain?:Terrain;
  private district?:DistrictGround;
  private nearbyRails=new Map<string,Point[]>();
  private walkers=new Walkers(this.scene);
  private trackedWalkers=0;
  private cars=new RoadTraffic();
  private contacts=new GroundContact();
  roadNoise(){return this.cars.roadNoise(this.camera)}
  streetState!:Street;
  private points?:Points;
  get shared(){return this.streetState.shared}
  get switch(){return this.streetState?.points}
  setSwitch(sw:Switch){
    this.cinema.reset();
    this.cab.wipers.clear();
    this.finish.probe.reset();
    this.timer=2;
    this.walkers.reset();
    this.cars.restart();
    this.streetState=new Street(this.pack,this.timetable!,sw);
    this.points??=new Points(this,sw);
  }
  private timetable?:Timetable;
  private fleet:{tram:Vehicle;ready:boolean;id:string}[]=[];
  private vehicle=new Vehicle();
  readonly cab=new Cab();
  get cabPitch(){return document.body.classList.contains('instruments-only')?.32:.08}
  private landmarks=new Map<string,{request:Promise<T.Group>;model?:T.Group;centre:number;range:number}>();
  private landmark(name:string,centre:number,range:number,fallback:T.Group){
    const gen=this.generation;
    let asset=this.landmarks.get(name);
    if(!asset){
      const request=new GLTFLoader().loadAsync('/models/'+name.toLowerCase()+'.glb').then(g=>g.scene);
      asset={request,centre,range};
      this.landmarks.set(name,asset);
    }
    const entry=asset;
    entry.centre=centre;
    entry.request.then(group=>{
      if(gen!==this.generation)return;
      const {originEasting,originNorthing}=group.getObjectByName(name)!.userData;
      const projection=this.pack.projection;
      group.position.set(originEasting-projection.origin_easting,0,projection.origin_northing-originNorthing);
      if(!entry.model){
        const planting=group.getObjectByName('Planting_and_lanterns');
        if(planting)parkFoliage(planting);
        const platinan=group.getObjectByName('Platinan');
        if(platinan)glazePlatinan(platinan);
        const glass=group.getObjectByName('NordstanGlass');
        if(glass instanceof T.Mesh)new T.TextureLoader().load('/nordstan.jpg',map=>{
          // Blender's glTF export already flipped the vertical texture coordinate.
          map.flipY=false;
          map.colorSpace=T.SRGBColorSpace;
          map.anisotropy=Math.min(8,this.renderer.capabilities.getMaxAnisotropy());
          glass.material=new T.MeshStandardMaterial({map,roughness:.27,metalness:.18});
          this.finish.apply(glass.material as T.Material);
        });
        this.scene.add(group);
      }
      entry.model=group;
      for(const [part,id] of [['Lappstiftet','way/175648796'],['Platinan','relation/10090801'],
                              ['Sveahuset','relation/9552812'],['Hotel_Eggers','relation/1229863'],['Centralstationen','way/13704175'],
                              ['Nils_Ericson_Terminalen','relation/13739531'],
                              ['Nils_Ericson_Terminalen','way/1096834918'],['Grand_Central','relation/23096726']]){
        if(!group.getObjectByName(part))continue;
        this.hiddenBuildings.add(id);
        const placeholder=this.features.get(id);
        if(placeholder)placeholder.object.visible=false;
      }
      this.dispose(fallback);
    }).catch(error=>{
      if(gen!==this.generation)return;
      this.landmarks.delete(name);
      console.warn('Using simplified '+name,error);
    });
  }
  private hiddenBuildings=new Set<string>();
  private detailed=false;
  private finish=new CityFinish();
  private distance=0; private generation=0; private timer=0;
  get distanceAlongTrack(){return this.distance}
  footView={yaw:0,pitch:.1,zoom:4.7};
  invertX=false;
  doorViews=true;
  private monitors=new DoorMonitors(document.getElementById('monitors')!);
  invertY=false;
  centreWalk(){
    this.footView={yaw:this.exterior?-.63:0,pitch:this.exterior?.33:.1,zoom:4.7};
  }
  private chunks:{id:string;url:string;bounds:number[]}[]=[];
  private loaded=new Map<string,string[]>(); private pending=new Set<string>();
  private assembling=new Map<string,{features:Feature[],next:number,priority:number}>();
  private wanted=new Set<string>();
  private features=new Map<string,{object:T.Object3D;refs:number}>();
  private sightline=new T.Raycaster();
  aimExterior(target:T.Vector3){
    const camera=this.camera,ray=this.sightline;
    const delta=camera.position.clone().sub(target);
    ray.far=delta.length()+.5;
    ray.set(target,delta.normalize());
    const buildings=this.scenery.children.filter(o=>o.userData.building);
    const [hit]=ray.intersectObjects(buildings);
    if(hit)camera.position.copy(target).addScaledVector(delta,Math.max(1,hit.distance-.55));
    camera.lookAt(target);
  }
  private lamp:T.Mesh|null=null;
  get pendingTiles(){return this.pending.size+this.assembling.size}
  renderStats(){
    const {width,height}=this.cinema.worldSize;
    return this.cinema.budget.settings.name+' · '+width+'×'+height+' · '+
      (this.loaded.size-this.assembling.size)+' tiles · '+this.pendingTiles+' pending';
  }
  constructor(canvas:HTMLCanvasElement){
    this.camera.layers.enable(furnitureLayer);
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
    // Count all three door feeds, mirror, main view and overlay together.
    this.renderer.info.autoReset=false;
    this.renderer.outputColorSpace=T.SRGBColorSpace;
    this.renderer.toneMapping=T.AgXToneMapping;
    this.renderer.toneMappingExposure=1.28;
    this.finish.watch(this.scene);
    const {light:sun,set}=lightCity(this.scene,this.renderer.extensions.has('EXT_color_buffer_float'),this.cab.interior);
    this.scene.add(this.precipitation.mesh,this.night.root);
    this.setConditions=(time,weather)=>{set(time,weather);this.cinema.reset()};
    this.finish.watch(this.cab.interior);
    this.cinema=new Cinema(this.renderer,sun);
    for(const car of this.cars.meshes)this.cinema.motion.track(car);
    this.scene.add(this.route,this.scenery,this.tram,...this.cars.meshes,this.contacts.mesh);
    const ground=new T.Mesh(new T.PlaneGeometry(18000,18000),new T.MeshStandardMaterial({color:'#899b85',roughness:1}));
    ground.rotation.x=-Math.PI/2;ground.position.y=-5;this.scene.add(ground);
    for(let i=0;i<3;i++){
      const section=new T.Group();
      this.box(section,2.55,2.8,8.5,0,1.75,0,'#e5e9dd');
      this.box(section,2.6,.8,8.55,0,.8,0,'#287bad');
      this.box(section,2.58,.95,6.6,0,2.15,0,'#244753');
      this.box(section,2.5,.32,8.5,0,3.3,0,'#e3e3d5');
      for(const z of [-2.7,2.7])for(const x of [-1,1]){
        const wheel=new T.Mesh(new T.CylinderGeometry(.34,.34,.18,12),new T.MeshStandardMaterial({color:'#28363b'}));
        wheel.rotation.z=Math.PI/2;wheel.position.set(x,.34,z);section.add(wheel);
      }
      if(i===0){this.box(section,2.25,1.2,.06,0,2.2,-4.28,'#244753');this.box(section,.3,.16,.08,-.85,.9,-4.32,'#fff0bd');this.box(section,.3,.16,.08,.85,.9,-4.32,'#fff0bd');}
      this.tram.add(section);this.sections.push(section);
    }
    this.vehicle.build((room,lever)=>this.cab.install(room,lever)).then(()=>{
      this.scene.add(this.vehicle.root);
      this.cinema.motion.track(this.vehicle.root);
      this.detailed=true;
    }).catch(error=>console.warn('Using simplified tram',error));
    const gesture=new ViewGesture();
    canvas.addEventListener('pointerdown',e=>{
      if(e.button===0&&gesture.down(e.pointerId,e.clientX,e.clientY))canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove',e=>{
      const move=gesture.move(e.pointerId,e.clientX,e.clientY);
      if(!move)return;
      if(move.scale!==1)this.zoomBy(move.scale);
      this.look(move.dx,move.dy);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'] as const)
      canvas.addEventListener(type,e=>gesture.up(e.pointerId));
    canvas.addEventListener('dblclick',()=>this.centreView());
    canvas.addEventListener('wheel',e=>{
      if(!this.exterior)return;
      e.preventDefault();
      this.zoomBy(Math.exp(e.deltaY*.0012));
    },{passive:false});
    addEventListener('resize',()=>this.resize());this.resize();
  }
  look(dx:number,dy:number){
    const view=this.switch?.outside?this.footView:this;
    dragLook(view,dx,dy,this.exterior,!!this.switch?.outside,this.invertX,this.invertY);
  }
  centreView(){
    if(this.switch?.outside)return this.centreWalk();
    this.yaw=0;this.pitch=this.exterior?.3:this.cabPitch;
  }
  zoomBy(factor:number){
    if(!this.exterior)return;
    const view=this.switch?.outside?this.footView:this;
    view.zoom=zoomDistance(view.zoom,factor,!!this.switch?.outside);
  }
  resize(){
    this.cinema.resize();
    this.frameCamera();
  }
  private frameCamera(){
    const cab=!this.exterior&&!this.switch?.outside;
    frameCab(this.camera,innerWidth,innerHeight,cab?this.cab.fov:null);
  }
  box(group:T.Group,w:number,h:number,l:number,x:number,y:number,z:number,color:string){const m=new T.Mesh(new T.BoxGeometry(w,h,l),new T.MeshStandardMaterial({color,roughness:.85}));m.position.set(x,y,z);group.add(m);return m}
  dispose(object:T.Object3D){object.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Line){if(o instanceof T.InstancedMesh)o.dispose();o.geometry.dispose();const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach((m:T.Material)=>{if(m===steel||this.surfaces.owns(m))return;if(m instanceof T.MeshBasicMaterial)m.map?.dispose();m.dispose()})}});object.removeFromParent()}
  private track:Timetable['path']=[];
  private opposingTrack:Timetable['path']=[];
  at(distance:number){return position(this.track,distance)}
  tangent(d:number){return this.at(d+1).sub(this.at(d-1)).normalize()}
  rails(points:T.Vector3[],group:T.Group){
    group.add(new T.Mesh(runningRails(points),steel));
  }
  ribbon(points:T.Vector3[],width:number,color:string,group:T.Group){
    const positions:number[]=[],indices:number[]=[];
    points.forEach((p,i)=>{const dir=points[Math.min(i+1,points.length-1)].clone().sub(points[Math.max(0,i-1)]).normalize();const side=dir.cross(up).normalize();
      for(const sign of [-1,1]){const v=p.clone().addScaledVector(side,sign*width/2);positions.push(v.x,v.y,v.z)}
      if(i){const n=i*2;indices.push(n-2,n-1,n,n-1,n+1,n)}
    });
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.85,
      ...surfaceDepth(width>10?'paving':'bed')}));group.add(mesh);return mesh;
  }
  async load(pack:Pack & {hidden_buildings?:string[]},direction:string){
    this.hiddenBuildings=new Set(pack.hidden_buildings);
    this.points=undefined;
    this.timetable=undefined;
    for(const slot of this.fleet)slot.tram.root.visible=false;
    this.generation++;this.loaded.clear();this.pending.clear();this.features.clear();this.chunks=[];
    this.assembling.clear();this.wanted.clear();
    [...this.route.children,...this.scenery.children].forEach(o=>this.dispose(o));
    this.vehicle.destination(pack.trip.trip_headsign);
    this.pack=pack;this.direction=direction;this.timer=2;this.yaw=0;this.pitch=.1;
    this.nearbyRails.clear();
    for(const p of pack.path){
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        const key=[Math.floor(p.x/16)+i,Math.floor(p.y/16)+j].join(',');
        if(!this.nearbyRails.has(key))this.nearbyRails.set(key,[]);
        this.nearbyRails.get(key)!.push(p);
      }
    }
    this.track=curvedTrack(pack.path.map(p=>[p.distance_m,p.x,p.z,-p.y]));
    const points=this.track.map(([,x,y,z])=>new T.Vector3(x,y-.12,z));
    this.ribbon(points,6.5,'#8e9491',this.route);
    this.rails(points.map(p=>p.clone().addScaledVector(up,.14)),this.route);
    for(const stop of pack.stops){
      const p=this.at(stop.distance_m),dir=this.tangent(stop.distance_m),right=dir.clone().cross(up).normalize();
      const platform=new T.Group();
      platform.add(new T.Mesh(platformGeometry(stop.distance_m,d=>this.at(d)),
        new T.MeshStandardMaterial({color:'#c7c7b9',...surfaceDepth('footway')})));
      this.route.add(platform);
      if(stop.name==='Brunnsparken')this.landmark('Brunnsparken',stop.distance_m,1250,platform);
      const pole=new T.Group();
      pole.position.copy(this.at(stop.distance_m-(stop.name==='Brunnsparken'?8:0))).addScaledVector(right,4);
      this.box(pole,.12,2.52,.12,0,1.26,0,'#354f5a');
      const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;const ctx=canvas.getContext('2d')!;
      ctx.fillStyle='#15394b';ctx.fillRect(0,0,512,128);ctx.fillStyle='#f0d54e';ctx.fillRect(0,0,75,128);ctx.font='bold 54px system-ui';ctx.fillStyle='#122e3c';ctx.fillText('2',22,83);ctx.font='30px system-ui';ctx.fillStyle='#fff';ctx.fillText(stop.name,90,75,stop.platform_code?320:410);
      if(stop.platform_code){
        ctx.fillStyle='#ffdc48';ctx.font='bold 34px system-ui';ctx.fillText(stop.platform_code,426,76,80);
      }
      const sign=new T.Mesh(new T.PlaneGeometry(3.2,.8),new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas)}));
      sign.position.y=2.91;sign.rotation.y=Math.atan2(-dir.x,-dir.z);
      const reverseSign=sign.clone();
      reverseSign.rotateY(Math.PI);
      pole.add(sign,reverseSign);this.route.add(pole);
      platformFurniture(pole);
      const marker=new T.Mesh(new T.TorusGeometry(1.8,.08,6,30),new T.MeshBasicMaterial({color:'#f9dc48'}));marker.rotation.x=Math.PI/2;marker.position.copy(p).y+=.07;this.route.add(marker);
    }
    const signalDistance=scriptedSignal(pack).distance_m;
    const signalPos=this.at(signalDistance).addScaledVector(this.tangent(signalDistance).cross(up).normalize(),2.5);
    this.box(this.route,.15,3,.15,signalPos.x,signalPos.y+1.5,signalPos.z,'#344a51');
    this.lamp=new T.Mesh(new T.SphereGeometry(.3,12,8),new T.MeshBasicMaterial({color:'#e95141'}));this.lamp.position.copy(signalPos).y+=3;this.route.add(this.lamp);
    // Both track directions use the same surveyed grid and bridge model.
    const banks=pack.stops.filter(s=>['Frihamnen','Nils Ericsonsplatsen'].includes(s.name));
    const crossing=pack.path.filter(p=>p.distance_m>=banks[0].distance_m&&p.distance_m<=banks[1].distance_m);
    const centre=crossing.reduce((a,b)=>a.z>b.z?a:b).distance_m;
    const gen=this.generation;
    const fallback=new T.Group();
    this.route.add(fallback);
    this.ribbon(crossing.filter(p=>Math.abs(p.distance_m-centre)<220)
      .map(p=>new T.Vector3(p.x,p.z-.45,-p.y)),40,'#a5b1b1',fallback);
    this.landmark('Hisingsbron',centre,1700,fallback);
    const [timetable,grid,south]=await Promise.all([
      fetch(`/routes/${direction}/traffic.json`).then(r=>r.json() as Promise<Timetable>),
      fetch('/routes/terrain.json').then(r=>r.json()).catch(()=>null),
      direction.endsWith('-full')?fetch('/routes/sources/southern-ground.json').then(r=>r.json()):undefined
    ]);
    if(gen!==this.generation)return;
    this.timetable=timetable;
    this.cars.reset(pack,timetable);
    this.night.reset();
    this.terrain=grid?new Terrain(grid,pack,timetable):undefined;
    if(this.terrain)this.route.add(this.terrain.build());
    this.district=direction.endsWith('-full')?new DistrictGround(pack,timetable,this.terrain,south):undefined;
    if(this.district)this.route.add(this.district.build(this.terrain));
    if(south){
      this.axelBridges();
      this.route.add(stadium(pack.projection));
    }
    this.route.add(grove(pack,timetable,(x,y)=>this.ground(x,y)));
    const branch=timetable.branch.path.map(([,x,y,z])=>new T.Vector3(x,y,z));
    this.ribbon(branch.map(p=>p.clone().addScaledVector(up,-.13)),3.2,'#8e9491',this.route);
    this.rails(branch.map(p=>p.clone().addScaledVector(up,.025)),this.route);
    this.opposingTrack=curvedTrack(timetable.path);
    this.night.sites=new LampSites([this.track,this.opposingTrack,timetable.branch.path],
      pack.stops.map(stop=>stop.distance_m),d=>this.at(d),this.cars.roads);
    const reverse=this.opposingTrack.map(([,x,y,z])=>new T.Vector3(x,y,z));
    this.ribbon(reverse.map(p=>p.clone().add(new T.Vector3(0,-.14,0))),3.1,'#8e9491',this.route);
    this.rails(reverse,this.route);
    const response=await fetch(`/routes/${direction}/scenery/index.json`);if(!response.ok)throw Error('Scenery index could not load');
    const index=await response.json();if(gen===this.generation)this.chunks=index.chunks;
  }
  private axelBridges(){
    const dx=316796.964132-this.pack.projection.origin_easting;
    const dy=6396385.980401-this.pack.projection.origin_northing;
    const point=(x:number,y:number,z:number)=>new T.Vector3(x+dx,z,-y-dy);
    // The southwest through tracks cross Guldmyntsgatan beside the Line 2 loop.
    const deck=(a:T.Vector3,b:T.Vector3,width:number)=>{
      const span=a.distanceTo(b);
      const frame=new T.Group();
      frame.position.copy(a).lerp(b,.5);
      frame.lookAt(b);
      this.route.add(frame);
      this.box(frame,width,.53,span,0,-.4,0,'#848783');
      for(const side of [-1,1]){
        const x=side*(width/2-.08);
        this.box(frame,.18,.27,span,x,-.01,0,'#bbbcb4');
        this.box(frame,.07,.07,span,x,1,0,'#455859');
        for(let z=-span/2;z<=span/2;z+=2)this.box(frame,.06,1,.06,x,.5,z,'#455859');
      }
    };
    const a=point(-37,-24,35.96),b=point(-80,-79,34.65);
    deck(a,b,10.8);
    const lateral=b.clone().sub(a).cross(up).normalize();
    for(const side of [-1,1]){
      const rail=[a,b].map(p=>p.clone().addScaledVector(lateral,side*1.7));
      this.rails(rail,this.route);
      this.ribbon(rail.map(p=>p.clone().addScaledVector(up,-.11)),3.3,'#939895',this.route);
    }
    deck(point(58.8,58.6,34.53),point(78.7,74.2,33.52),8.6);
  }
  ground(x:number,y:number){
    const measured=this.terrain?.ground(x,y)??this.district?.ground(x,y);
    if(measured!==undefined)return measured;
    const samples=this.pack.ground_reference?.samples??[];let best=Infinity,z=1.5;
    for(const p of samples){const d=(p.x-x)**2+(p.y-y)**2;if(d<best&&p.ground_z_m!==null){best=d;z=p.ground_z_m}}
    if(best>150*150){
      let nearest=Infinity;
      for(const p of this.pack.path){
        const d=(p.x-x)**2+(p.y-y)**2;
        if(d<nearest){nearest=d;z=p.z-.12}
      }
    }
    return z;
  }
  private streetHeight(x:number,y:number){
    const rails=this.nearbyRails.get([Math.floor(x/16),Math.floor(y/16)].join(','));
    let height=this.ground(x,y)-.15,best=12**2;
    let rail:Point|undefined;
    if(rails)for(const p of rails){
      const d=(p.x-x)**2+(p.y-y)**2;
      if(d<best){best=d;rail=p}
    }
    return rail?Math.min(height,rail.z-.17):height;
  }
  private feature(f:Feature):T.Object3D|null{
    if(this.hiddenBuildings.has(f.id)||this.district&&stadiumWays.has(f.id)||
      f.id==='relation/15954781')return null;
    const group=new T.Group();
    if(f.geometry==='LineString'){
      if(f.kind!=='street'||deckWays.has(f.id)||['way/28482584','way/28482587'].includes(f.id))return null;
      const coords=f.coordinates as number[][];
      const road=gardenBridge(f.id,coords,f.tags,this.pack.projection.origin_easting)??
        roadMesh(coords,f.tags,(x,y)=>this.streetHeight(x,y));
      if(road){
        this.cars.add(f.id,road,f.tags);
        this.night.sites?.addRoad(f.id,this.cars.roads.get(f.id));
      }
      return road??null;
    }else{
      const rings=f.coordinates as number[][][];if(!rings.length)return null;
      const outers=rings.filter((_,i)=>!rings.some((r,j)=>i!==j&&this.contains(r,rings[i][0])));
      for(const outer of outers){
        if(f.id==='relation/12798352'){
          group.add(gustavSquare(outer,this.pack.projection));
          continue;
        }
        const shape=new T.Shape(outer.map(p=>new T.Vector2(p[0],p[1])));
        for(const hole of rings)if(hole!==outer&&this.contains(outer,hole[0])&&!outers.includes(hole))shape.holes.push(new T.Path(hole.map(p=>new T.Vector2(p[0],p[1]))));
        const [x,y]=outer[0],z=f.kind==='water'?0:this.ground(x,y)-.25;
        // A flat lawn at one corner's elevation can float across a cutting.
        // Leave unmeasured grass to the terrain surface in the outer districts.
        if(f.kind==='green' && this.direction.endsWith('-full') &&
          !this.pack.ground_reference.samples.some(sample=>Math.hypot(sample.x-x,sample.y-y)<150))continue;
        const hash=[...f.id].reduce((a,c)=>a+c.charCodeAt(0),0);
        if(f.tags.building==='ship'||f.tags.building==='houseboat'){
          group.add(vessel(outer,f.id,f.tags.building==='houseboat'));
        }else if(f.tags.amenity==='shelter'&&f.tags.shelter_type==='public_transport'){
          // Gropegårdsgatan A overlaps the reviewed inbound rail in the map.
          // Move only its visual canopy onto the right platform in both packs.
          if(f.id==='way/1255591331'){
            const shifted=outer.map(([x,y])=>[x+.68,y-3.4]);
            group.add(mappedShelter(shifted,new T.Shape(shifted.map(([x,y])=>new T.Vector2(x,y))),this,f.tags.height));
          }else group.add(mappedShelter(outer,shape,this,f.tags.height));
        }else if(f.kind==='building'){
          group.userData.building=true;
          const house=campus.get(f.id);
          if(house){
            group.add(pedagogen(house,outer,z));
            continue;
          }
          if(f.id==='way/34590578'){
            group.add(annedal(outer,(u,v)=>this.ground(u,v)));
            continue;
          }
          if(f.id==='way/215300276'){
            group.add(glasiaren(shape,z));
            continue;
          }
          if(f.id==='way/24059735'){
            group.add(cathedral(outer,z,new T.TextureLoader().load('/domkyrkan.jpg')));
            continue;
          }
          const garden=Math.hypot(x+this.pack.projection.origin_easting-317898,
            y+this.pack.projection.origin_northing-6397335)<450;
          const kind=f.tags.building;
          if(garden&&(['house','terrace','detached','semidetached_house'].includes(kind)||
            (kind==='yes'&&f.tags['building:material']==='wood'))){
            group.add(gardenHouse(outer,f.tags,z,hash));
            continue;
          }
          const small=['garage','garages','service','shed','roof'].includes(kind);
          const height=f.height_m??(Number(f.tags['building:levels'])*3.2||
            (small?3.2:garden?6.4:10+hash%5*3));
          const nominal=Math.max(3,Math.min(100,height));
          const lot=this.district&&this.terrain?.ground(x,y)===undefined&&outer.length>=3
            ? hillsideBuilding(outer,nominal,(u,v)=>this.district!.ground(u,v)??z+.25)
            : {bottom:z,height:nominal};
          const mesh=this.surfaces.building(shape,lot.height,hash,Math.max(.5,lot.bottom+5.1));
          mesh.position.y=lot.bottom;
          mesh.updateMatrixWorld();
          group.add(mesh);
        }else{
          const g=new T.ShapeGeometry(shape);
          g.rotateX(-Math.PI/2);
          const mesh=new T.Mesh(g,f.kind==='water'?this.surfaces.water:
            new T.MeshStandardMaterial({color:f.kind==='green'?'#6e966d':'#b8bbb0',side:T.DoubleSide,
              ...surfaceDepth(f.kind==='green'?'grass':'paving')}));
          mesh.position.y=f.kind==='street'||f.kind==='green'?
            pavingHeight(outer,z,this.pack.path,this.timetable!.path):z;
          if(f.kind==='water')this.river.observe(mesh,this.camera);
          group.add(mesh);
        }
      }
    }
    return group;
  }
  private contains(r:number[][],p:number[]){let inside=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside}return inside}
  private stream(){
    const p=this.at(this.distance),radius=480,gen=this.generation;
    const wanted=new Set(this.chunks.filter(c=>c.bounds[0]<p.x+radius&&c.bounds[2]>p.x-radius&&c.bounds[1]<-p.z+radius&&c.bounds[3]>-p.z-radius).map(c=>c.id));
    this.wanted=wanted;
    for(const [id,ids] of this.loaded)if(!wanted.has(id)){
      this.assembling.delete(id);
      for(const fid of ids){
        const f=this.features.get(fid)!;
        if(--f.refs===0){this.cars.remove(fid);this.dispose(f.object);this.features.delete(fid)}
      }
      this.loaded.delete(id);
    }
    for(const chunk of this.chunks)if(wanted.has(chunk.id)&&!this.loaded.has(chunk.id)&&!this.pending.has(chunk.id)){
      this.pending.add(chunk.id);
      fetch(`/routes/${this.direction}/${chunk.url}`).then(r=>{if(!r.ok)throw Error('Scenery chunk unavailable');return r.json()}).then(data=>{
        if(gen!==this.generation||!this.wanted.has(chunk.id))return;
        const [x,y,a,b]=chunk.bounds;
        const priority=Math.hypot((x+a)/2-p.x,(y+b)/2+p.z);
        this.loaded.set(chunk.id,[]);
        this.assembling.set(chunk.id,{features:data.features,next:0,priority});
      }).catch(e=>console.warn(e)).finally(()=>{if(gen===this.generation)this.pending.delete(chunk.id)});
    }
  }
  private assembleTiles(){
    if(!this.assembling.size)return;
    // Share a single time budget across all downloads that finished together.
    const deadline=performance.now()+3;
    for(const [id,tile] of [...this.assembling].sort((a,b)=>a[1].priority-b[1].priority)){
      const ids=this.loaded.get(id)!;
      while(tile.next<tile.features.length){
        const f=tile.features[tile.next++];
        const existing=this.features.get(f.id);
        if(existing){
          existing.refs++;
          ids.push(f.id);
        }else{
          const object=this.feature(f);
          if(object){
            this.features.set(f.id,{object,refs:1});
            this.scenery.add(object);
            ids.push(f.id);
          }
        }
        if(performance.now()>=deadline)return;
      }
      this.assembling.delete(id);
    }
  }
  toggle(){
    this.cinema.reset();
    this.exterior=!this.exterior;
    this.pitch=this.exterior?.27:this.cabPitch;this.yaw=this.exterior?-.82:0;
    this.centreWalk();
    document.body.classList.toggle('exterior',this.exterior);
  }
  render(distance:number,dt:number,signals:SignalState[],doors:string,remaining:number,clock:number,elapsed:number){
    this.renderer.info.reset();
    this.frameCamera();
    for(const entry of this.landmarks.values()){
      if(entry.model)entry.model.visible=Math.abs(distance-entry.centre)<entry.range;
    }
    this.walkers.render(this,distance,clock,this.streetState.crossing,doors,elapsed);
    this.points?.render(this,this.switch,dt);
    this.surfaces.water.uniforms.seconds.value=clock;
    if(!this.pack)return;this.distance=distance;this.timer+=dt;if(this.timer>1){this.timer=0;this.stream()}
    this.assembleTiles();
    if(this.lamp)(this.lamp.material as T.MeshBasicMaterial).color.set(signals[0]?.red?'#ee4935':'#49df8a');
    if(!this.detailed)this.sections.forEach((section,i)=>{const d=distance-4.3-i*9;section.position.copy(this.at(d));trackOrientation(section.quaternion,this.at(d+4),this.at(d-4))});
    this.tram.visible=(this.exterior||this.switch.outside)&&!this.detailed;
    this.vehicle.root.visible=this.detailed;
    if(this.vehicle.root.visible)this.vehicle.pose(distance,d=>this.at(d),doors,remaining);
    const front=this.at(distance),dir=this.at(distance-4).sub(this.at(distance-11)).normalize(),heading=Math.atan2(dir.x,-dir.z);
    this.cars.render(clock,front,this.landmarks.get('Hisingsbron')?.model?.visible);
    if(this.timetable&&this.detailed)this.renderTraffic(this.timetable,clock,front);
    this.night.update(distance,this.pack.length_m,d=>this.at(d),front,dir,this.cars.meshes[0],
      this.fleet.filter(s=>s.ready&&s.tram.root.visible).map(s=>s.tram.cars[0]),
      (x,y)=>this.streetHeight(x,y));
    const people=this.walkers.visibleRoots;
    while(this.trackedWalkers<people.length)this.cinema.motion.track(people[this.trackedWalkers++]);
    this.contacts.begin(this.cars.meshes[0],people);
    this.contacts.tram(this.vehicle);
    for(const slot of this.fleet)this.contacts.tram(slot.tram);
    if(this.exterior){const angle=heading+this.yaw;const target=this.at(distance-15.33).add(new T.Vector3(0,1.8,0));this.camera.position.copy(target).add(new T.Vector3(-Math.sin(angle)*this.zoom*Math.cos(this.pitch),Math.max(1.2,Math.sin(this.pitch)*this.zoom+2),Math.cos(angle)*this.zoom*Math.cos(this.pitch)));this.aimExterior(target)}
    else{this.camera.position.copy(front).addScaledVector(dir,-1).add(new T.Vector3(0,2.3,0));const angle=heading+this.yaw;this.camera.lookAt(this.camera.position.clone().add(new T.Vector3(Math.sin(angle)*Math.cos(this.pitch),Math.sin(-this.pitch),-Math.cos(angle)*Math.cos(this.pitch))))}
    const inCab=this.detailed&&!this.exterior&&!this.switch.outside;
    this.cab.root.visible=false;
    this.monitors.capture(this.renderer,this.scene,this.vehicle.cars,clock,inCab&&this.doorViews&&doors!=='closed');
    this.cab.root.visible=inCab;
    if(this.cab.root.visible){
      this.cab.place(this.vehicle.cars[0],this.camera,this.yaw,this.pitch);
      this.cab.reflect(this.renderer,this.scene,clock);
      this.vehicle.root.visible=false;
    }
    if(this.switch.outside)this.points?.walk(this,this.switch);
    this.finish.probe.update(this.renderer,this.scene,front,this.vehicle.root,this.cab.root,
      clock,this.cinema.budget.settings.reflections);
    this.river.capture(this.renderer,this.scene,this.camera,this.surfaces.water,
      this.cab.root,clock,this.cinema.budget.settings.reflections);
    this.precipitation.update(clock,!this.cinema.budget.settings.temporal);
    this.cinema.render(this.scene,this.camera,dt);
    this.precipitation.mesh.visible=false;
    if(inCab)this.cab.draw(this.renderer,this.camera);
    this.surfaces.water.uniforms.hasRiver.value=false;
    this.monitors.draw(this.renderer);
  }

  private renderTraffic(data:Timetable,clock:number,player:T.Vector3){
    const visible=nearby(data,clock,player,this.streetState.reservation).map(entry=>({
      ...entry,sample:(d:number)=>position(this.opposingTrack,d)
    }));
    for(const {run,pose} of this.shared.actors){
      const sample=(d:number)=>this.shared.sample(run,d)??this.at(d);
      if(!this.shared.sample(run,pose.distance)&&(pose.distance<31||pose.distance>this.pack.length_m))continue;
      const range=sample(pose.distance).distanceTo(player);
      if(range<500)visible.push({run,pose,range,sample});
    }
    while(this.fleet.length<visible.length){
      const slot={tram:new Vehicle(),ready:false,id:''};
      this.fleet.push(slot);
      slot.tram.root.visible=false;
      this.scene.add(slot.tram.root);
      slot.tram.build().then(()=>{
        this.cinema.motion.track(slot.tram.root);
        slot.ready=true;
      }).catch(error=>console.warn(error));
    }
    this.fleet.forEach((slot,i)=>{
      const entry=visible[i];
      slot.tram.root.visible=slot.ready&&!!entry;
      if(!entry||!slot.ready)return;
      const {run,pose}=entry;
      if(slot.id!==run.id){
        slot.tram.destination(run.destination,run.line,run.colour);
        slot.id=run.id;
      }
      slot.tram.pose(pose.distance,entry.sample,pose.doors,pose.remaining);
    });
  }
}
