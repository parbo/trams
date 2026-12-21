import * as T from 'three';

// Timber rows on Carl Skottsbergs gata and Fyrdalersgatan. One draw per plot.
type P=[number,number,number];
const palette=[0xdab978,0xacc4b2,0x91aec3,0xe3dbc5,0xc0c6c6];
const tile=0xa8583d,trim=0xf6ebdc,glass=0x354855,brick=0x874438;
export function gardenHouse(ring:number[][],tags:Record<string,string>,z:number,seed:number){
  const pts=ring.slice(0,-1).map(([x,y])=>new T.Vector2(x,y));
  const edges=pts.map((p,i)=>pts[(i+1)%pts.length].clone().sub(p));
  const axis=edges.reduce((a,b)=>a.lengthSq()>b.lengthSq()?a:b).clone().normalize();
  const centre=new T.Box2().setFromPoints(pts).getCenter(new T.Vector2());
  const row=tags.house==='terraced';
  // Narrow individual plots share a ridge running across their party walls.
  const normal=row&&Math.max(...edges.map(e=>e.length()))>8?axis:new T.Vector2(-axis.y,axis.x);
  const across=(p:T.Vector2)=>normal.dot(p)-normal.dot(centre);
  const half=Math.max(...pts.map(p=>Math.abs(across(p))));
  const floors=Number(tags['building:levels'])===1?1:2;
  const eaves=3*floors+.55,rise=Math.min(3,half*.5);
  const wall=tags['building:colour']==='lightgrey'?0xc5c7c3:palette[seed%palette.length];
  const positions:number[]=[],colors:number[]=[];
  function face(color:number,...points:P[]){
    const c=new T.Color(color);
    for(let i=2;i<points.length;i++)for(const p of [points[0],points[i-1],points[i]]){
      positions.push(...p);colors.push(c.r,c.g,c.b);
    }
  }
  const top=(p:T.Vector2):P=>[p.x,eaves+rise*(1-Math.abs(across(p))/half),-p.y];
  function split(poly:T.Vector2[],side:number){
    const out:T.Vector2[]=[];
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],u=across(a),v=across(b);
      if(u*side>=0)out.push(a);
      if(u*v<0)out.push(a.clone().lerp(b,u/(u-v)));
    }
    return out;
  }
  for(const indices of T.ShapeUtils.triangulateShape(pts,[])){
    for(const side of [-1,1])face(tile,...split(indices.map(i=>pts[i]),side).map(top));
  }
  const sign=T.ShapeUtils.isClockWise(pts)?-1:1;
  for(const [i,p] of pts.entries()){
    const q=pts[(i+1)%pts.length],edge=edges[i],w=edge.length();
    if(w<.01)continue;
    const u=edge.x/w,v=edge.y/w;
    const at=(x:number,h:number,d=0):P=>[p.x+x*u+sign*d*v,h,-p.y-x*v+sign*d*u];
    const rect=(color:number,x:number,h:number,width:number,height:number,d:number)=>
      face(color,at(x-width/2,h,d),at(x+width/2,h,d),at(x+width/2,h+height,d),at(x-width/2,h+height,d));
    rect(0x756e65,w/2,-8,w,8.48,0);
    rect(wall,w/2,.48,w,eaves-.48,0);
    const a=across(p),b=across(q);
    if(a*b<0)face(wall,top(p),top(p.clone().lerp(q,a/(a-b))),top(q),at(w,eaves),at(0,eaves));
    else face(wall,at(0,eaves),at(w,eaves),top(q),top(p));
    if(w<2||(row&&Math.abs(edge.dot(normal))/w>.9))continue;
    rect(0x64544b,w/2,eaves-.13,w,.16,.07);
    for(let t=.15;t<w;t+=.27)rect(0x968774,t,.48,.016,eaves-.61,.01);
    const bays=Math.max(1,Math.round(w/2.5));
    for(let j=0;j<bays;j++){
      const x=(j+.5)*w/bays;
      for(let f=0;f<floors;f++){
        if(!f&&j===0&&bays>1){
          rect(trim,x,.36,1.3,2.4,.04);
          rect(seed%2?0x356760:brick,x,.36,1.08,2.27,.07);
          rect(glass,x,1.99,.75,.49,.09);
          continue;
        }
        const h=1.04+3*f;
        rect(trim,x,h,1.28,1.62,.04);
        rect(glass,x,h+.09,1.1,1.44,.07);
        rect(trim,x,h,.05,1.6,.09);
        for(const y of [.56,1.04])rect(trim,x,h+y,1.15,.045,.09);
      }
    }
  }
  if(!row||seed%2===0){
    const cap=(i:number,h:number):P=>[centre.x+(i===0||i===3?-.33:.33),eaves+rise+h,-centre.y+(i<2?-.4:.4)];
    for(let i=0;i<4;i++)face(brick,cap(i,-.6),cap((i+1)%4,-.6),cap((i+1)%4,.9),cap(i,.9));
    face(brick,cap(0,.9),cap(1,.9),cap(2,.9),cap(3,.9));
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}));
  mesh.position.y=z;
  return mesh;
}
