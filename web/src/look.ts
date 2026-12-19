export function dragLook(view:{yaw:number;pitch:number;zoom:number},dx:number,dy:number,
                         exterior:boolean,walking:boolean,invertX:boolean,invertY:boolean){
  // Positive yaw looks right. Outside, the camera moves around the target
  // in the opposite direction. Positive pitch looks down from above.
  view.yaw+=dx*(invertX?-.004:.004);
  const minimum=exterior?(walking?.02:Math.asin(-.8/view.zoom)):-.55;
  view.pitch=Math.max(minimum,Math.min(1.15,view.pitch+dy*(invertY?-.003:.003)));
}
