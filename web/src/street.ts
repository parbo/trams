import {Vector3} from 'three';
import {Crossing} from './crossing.ts';
import {SharedTrack} from './shared.ts';
import {Reservation,type Timetable} from './traffic.ts';
import type {Switch} from './switch';
import type {Pack} from './scene';

type State={clock_s:number;distance_m:number;speed_mps:number};

// Keep track occupancy independent of the renderer and optional vehicle model.
export class Street {
  readonly crossing:Crossing;
  readonly shared:SharedTrack;
  readonly reservation:Reservation;
  readonly points:Switch;
  private timetable:Timetable;
  constructor(pack:Pack,data:Timetable,points:Switch){
    this.points=points;
    this.timetable=data;
    this.crossing=new Crossing(pack);
    this.shared=new SharedTrack(data);
    const p=pack.path.find(p=>p.id===points.site.id)!;
    this.reservation=new Reservation(data.path,new Vector3(p.x,p.z,-p.y));
  }
  get occupied(){
    return this.reservation.occupied||this.shared.actors.some(({pose})=>
      pose.distance>=this.points.distance-7&&pose.distance<=this.points.distance+36);
  }
  action(key:string,s:State,braked:boolean){
    if((key==='q'||key==='k'&&!this.points.secured)&&this.occupied)return;
    this.points.action(key,s.distance_m,s.speed_mps,braked);
  }
  update(s:State,dt:number,walk:number,bell:boolean){
    const {clock_s:clock,distance_m:front,speed_mps:speed}=s;
    const gap=this.points.distance-front;
    this.points.update(clock,front,walk,dt);
    this.reservation.update(this.timetable,clock,this.points.failed&&gap<125&&gap>-65);
    this.shared.update(clock,front);
    // Let the rear of a leading vehicle leave the crossing before a pedestrian
    // can step into our path.
    const clear=!this.shared.actors.some(({pose})=>pose.distance>front&&
      pose.distance<=this.crossing.distance+32);
    if(clear)this.crossing.update(clock,front,speed,bell);
    return Math.min(this.crossing.limit??Infinity,this.points.limit??Infinity,
      this.shared.limit,this.points.secured?front:Infinity);
  }
}
