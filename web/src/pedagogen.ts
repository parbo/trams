import * as T from 'three';
import {Parts} from './landmarkParts.ts';

export const campus=new Map([['way/52143531','A'],['way/148158006','B'],['way/84872311','C']]);

export function pedagogen(house:string,ring:number[][],base:number){
  const p=new Parts(),glass=house==='B',old=house==='A',height=old?23:glass?22.5:18;
  const [ox,oy]=ring[0],local=ring.map(([x,y])=>new T.Vector2(x-ox,y-oy));
  const shape=new T.Shape(local);
  const wall=old?0xe1d6bd:glass?0x416372:0xa36248;
  const trim=old?0xb7a58d:glass?0x849498:0xeacba3;
  const moulding=glass?0x303f46:0xf2e5ce,slate=0x465059;
  const shell=(color:number,z:number,h:number)=>{
    p.add(color,new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false}).rotateX(-Math.PI/2),0,z,0);
  };
  shell(wall,-3,height+3);
  shell(slate,height,.38);
  const orientation=T.ShapeUtils.isClockWise(local)?1:-1;
  for(let i=1;i<local.length;i++){
    const a=local[i-1],b=local[i],len=a.distanceTo(b);
    if(len<.1)continue;
    const yaw=Math.atan2(b.y-a.y,b.x-a.x);
    const at=(color:number,g:T.BufferGeometry,u:number,y:number,out:number)=>{
      p.add(color,g,a.x+u*Math.cos(yaw)-orientation*out*Math.sin(yaw),
        y,-a.y-u*Math.sin(yaw)-orientation*out*Math.cos(yaw),yaw);
    };
    const bar=(color:number,u:number,y:number,w:number,h:number,d:number,out:number)=>
      at(color,new T.BoxGeometry(w,h,d),u,y,out);
    bar(slate,len/2,.32,len,1.15,.22,.04);
    bar(trim,len/2,height-1.6,len,2.7,.16,.04);
    bar(moulding,len/2,height-.27,len+.14,.36,.52,.11);
    bar(moulding,len/2,height-3,len,.2,.29,.08);
    if(len<2)continue;
    const glassBay=glass||(old&&i>=17&&i<=28);
    const n=Math.max(1,Math.round(len/(glassBay?2.45:3.34)));
    const width=len/n;
    const floors=old?5:glass?5:4,step=(height-3.25)/floors;
    for(let j=0;j<n;j++){
      const u=(j+.5)*width;
      if(glassBay){
        bar(0x263e48,u-width/2,height/2,.13,height,.32,.11);
        for(let k=0;k<floors;k++){
          const tint=[0x597c89,0x7294a0,0x4a6978,0x94a9ac][(j+3*k)%4];
          bar(tint,u,(k+.5)*step,width-.14,step-.34,.11,.14);
          bar(moulding,u,(k+1)*step,width,.23,.38,.16);
        }
        bar(0x6a8993,u,height-1.66,width-.22,1.94,.13,.16);
      }else{
        const w=Math.min(1.58,width*.58);
        for(let k=0;k<floors;k++){
          const h=step*.54,y=(k+.5)*step+.22;
          const pane=(j+k)%3===0?0x39505b:0x263c48;
          bar(pane,u,y,w,h,.14,.08);
          if(old||k===0)at(pane,new T.CircleGeometry(w/2,10,0,Math.PI)
            .rotateY(orientation>0?Math.PI:0),u,y+h/2,.15);
          bar(moulding,u,y,.075,h,.07,.17);
          bar(moulding,u,y+h*.19,w,.07,.07,.18);
          bar(trim,u,y-h/2,w+.35,.17,.42,.13);
        }
        for(const s of [-1,0,1])bar(moulding,u+s*width*.31,height-.85,.28,.62,.27,.12);
      }
    }
    if(len>25){
      bar(moulding,len/2,2.2,5.6,4.4,.51,.29);
      bar(0x20333b,len/2,1.9,4.3,3.8,.26,.61);
      bar(trim,len/2,1.9,.13,3.8,.13,.79);
      bar(slate,len/2,4.37,6.3,.25,2.6,1.1);
    }
  }
  const model=p.mesh('Pedagogen '+house);
  model.position.set(ox,base,-oy);
  return model;
}
