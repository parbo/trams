import * as T from 'three';

// Keep the mapped roof continuous. Leave a passage between seating areas.
export function shelterFrame(length:number,depth:number,height:number){
  const frame=new T.Group();
  const count=Math.max(1,Math.ceil(length/7));
  const pitch=length/count;
  const width=count===1?pitch*.9:pitch-1.4;
  const seat=Math.min(2.6,width*.67);
  const parts:{matrix:T.Matrix4;color:string}[]=[];
  const box=(w:number,h:number,d:number,x:number,y:number,z:number,color='#254852')=>
    parts.push({matrix:new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z),color});
  const glass=new T.InstancedMesh(new T.BoxGeometry(width,height-.28,.024),
    new T.MeshStandardMaterial({color:'#94c9d5',transparent:true,opacity:.33,depthWrite:false}),count);
  for(let i=0;i<count;i++){
    const centre=(i+.5)*pitch-length/2;
    for(const sign of [-1,1]){
      const end=centre+sign*width/2;
      box(.065,height,.065,end,height/2,0);
      box(.065,height,.065,end,height/2,-depth*.69);
      box(.095,.46,.31,centre+sign*seat*.36,.23,-.31);
    }
    box(.065,height,.065,centre,height/2,0);
    box(width,.055,.04,centre,1.37,0,'#e1e9e7');
    box(seat,.10,.41,centre,.47,-.31,'#af784d');
    glass.setMatrixAt(i,new T.Matrix4().makeTranslation(centre,height/2+.045,0));
  }
  const solid=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.85}),parts.length);
  parts.forEach(({matrix,color},i)=>{
    solid.setMatrixAt(i,matrix);
    solid.setColorAt(i,new T.Color(color));
  });
  frame.add(solid,glass);
  return frame;
}
