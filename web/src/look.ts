export function dragLook(view:{yaw:number;pitch:number;zoom:number},dx:number,dy:number,
                         exterior:boolean,walking:boolean,invertX:boolean,invertY:boolean){
  // Positive yaw looks right. Outside, the camera moves around the target
  // in the opposite direction. Positive pitch looks down from above.
  view.yaw+=dx*(invertX?-.004:.004);
  const minimum=exterior?(walking?.02:Math.asin(-.8/view.zoom)):-.55;
  view.pitch=Math.max(minimum,Math.min(1.15,view.pitch+dy*(invertY?-.003:.003)));
}

export function zoomDistance(distance:number,factor:number,onFoot:boolean){
  return Math.max(onFoot?2.8:9,Math.min(onFoot?9:100,distance*factor));
}

export class ViewGesture {
  private contacts=new Map<number,[number,number]>();
  down(id:number,x:number,y:number){
    if(this.contacts.size===2)return false;
    this.contacts.set(id,[x,y]);
    return true;
  }
  up(id:number){this.contacts.delete(id)}
  move(id:number,x:number,y:number){
    const last=this.contacts.get(id);
    if(!last)return;
    this.contacts.set(id,[x,y]);
    if(this.contacts.size===1)return {dx:x-last[0],dy:y-last[1],scale:1};
    for(const [key,[a,b]] of this.contacts)if(key!==id){
      // Avoid jumps when the fingertips meet or pass one another.
      const before=Math.max(16,Math.hypot(last[0]-a,last[1]-b));
      const after=Math.max(16,Math.hypot(x-a,y-b));
      return {dx:0,dy:0,scale:before/after};
    }
  }
}
