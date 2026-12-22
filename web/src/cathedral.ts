import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Local +Z looks west towards Västra Hamngatan. The west wall and the
// nave axis come from OSM 24059735, heights from parts 232120021–28.
export function cathedral(ring:number[][],base:number,photo:T.Texture){
  const root=new T.Group();
  const [a,b]=[ring[6],ring[10]];
  root.position.set((a[0]+b[0])/2,base,-(a[1]+b[1])/2);
  root.rotation.y=Math.atan2(a[1]-b[1],a[0]-b[0]);
  const width=Math.hypot(a[0]-b[0],a[1]-b[1]);
  const stone=new T.MeshStandardMaterial({color:0xe9d8b8});
  const brick=new T.MeshStandardMaterial({color:0xbba17e});
  const copper=new T.MeshStandardMaterial({color:0x52847f,roughness:.65});
  const dark=new T.MeshStandardMaterial({color:0x25383d});
  const gold=new T.MeshStandardMaterial({color:0xeab650});
  photo.colorSpace=T.SRGBColorSpace;
  photo.anisotropy=4;
  const facade=new T.MeshBasicMaterial({map:photo});
  const batches=new Map<T.Material,T.BufferGeometry[]>();
  function add(m:T.Material,g:T.BufferGeometry,x:number,y:number,z:number,angle=0){
    if(!batches.has(m))batches.set(m,[]);
    batches.get(m)!.push(g.rotateY(angle).translate(x,y,z));
  }
  function box(m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number){
    add(m,new T.BoxGeometry(w,h,d),x,y,z);
  }
  // Sample only the masonry above the crowd. Coordinates in ArildV's
  // 960 × 1741 photograph, with a separate projection for each level.
  function panel(x:number,y:number,z:number,w:number,h:number,
                 left:number,top:number,right:number,bottom:number,angle=0){
    const g=new T.PlaneGeometry(w,h),uv=g.getAttribute('uv');
    for(let i=0;i<4;i++)uv.setXY(i,(i%2?right:left)/960,1-(i<2?top:bottom)/1741);
    add(facade,g,x,y,z,angle);
  }
  box(brick,0,9, -6.4,width,19,12.8);
  box(stone,0,.26,.04,width+.2,.72,.25);
  panel(0,9.52,.08,width,17.92,139,979,826,1508);
  box(stone,0,18.5,-6.4,width+.6,.35,13.4);
  box(copper,0,18.75,-6.4,width+.72,.16,13.52);
  box(stone,0,12.4,1,14.4,1.3,2.4);
  box(stone,0,13.15,1,15,.24,2.8);
  const pediment=new T.Shape();
  pediment.moveTo(-7.55,0);pediment.lineTo(7.55,0);pediment.lineTo(0,3.2);pediment.closePath();
  add(stone,new T.ExtrudeGeometry(pediment,{depth:2.5,bevelEnabled:false}),0,13.25,0);
  for(const sign of [-1,1]){
    const trim=new T.BoxGeometry(8.35,.17,.3).rotateZ(-sign*.40);
    add(copper,trim,sign*3.78,14.95,2.52);
  }
  for(const x of [-5.7,-3.85,3.85,5.7]){
    add(stone,new T.CylinderGeometry(.56,.71,10.8,16),x,6.12,1.37);
    for(const y of [.5,11.44])box(stone,x,y,1.37,1.6,.6,1.6);
  }
  box(dark,0,2.27,.14,2.97,4.55,.18);
  for(let i=0;i<3;i++)box(stone,0,.08+i*.15,3.08-i*.45,14.4,.15,1.2);

  // Nave, transepts, semicircular apse and shallow copper roofs.
  box(brick,0,7.25,-30.7,24.5,15.5,36);
  box(brick,0,7,-29.2,40.9,15,14.3);
  add(brick,new T.CylinderGeometry(11,11,15.5,24),0,7.25,-47.4);
  add(copper,new T.CylinderGeometry(.15,11.45,2,24),0,16,-47.4);
  // Surveyed entrance locations, approximate joinery and sandstone surrounds.
  function portal(x:number,z:number,angle:number){
    function piece(m:T.Material,u:number,h:number,r:number,w:number,height:number,d:number){
      add(m,new T.BoxGeometry(w,height,d),x+u*Math.cos(angle)+r*Math.sin(angle),
        h,z-u*Math.sin(angle)+r*Math.cos(angle),angle);
    }
    piece(stone,0,2.38,.13,3.55,4.76,.36);
    piece(dark,0,2.15,.33,2.76,3.92,.1);
    piece(brick,0,2.15,.4,.06,3.92,.05);
    piece(stone,0,4.79,.25,3.94,.28,.7);
    piece(stone,0,.1,.4,3.8,.2,1.3);
    for(const sign of [-1,1])piece(gold,sign*.15,1.85,.44,.07,.45,.08);
  }
  box(stone,0,14.78,-30.7,25.24,.42,36.4);
  box(stone,0,14.29,-29.2,41.55,.4,14.98);
  add(stone,new T.CylinderGeometry(11.42,11.2,.42,24),0,14.78,-47.4);
  add(stone,new T.CylinderGeometry(11.24,11.24,.38,24),0,.62,-47.4);
  // The choir roof sits behind a brick parapet above the pale cornice.
  add(brick,new T.CylinderGeometry(11,11,1.14,24),0,15.54,-47.4);
  add(copper,new T.CylinderGeometry(11.13,11.13,.13,24),0,16.16,-47.4);
  add(copper,new T.CylinderGeometry(11.46,11.46,.11,24),0,15.04,-47.4);
  for(const sign of [-1,1]){
    const angle=Math.PI+sign*3*Math.PI/16;
    const sx=Math.sin(angle),cz=Math.cos(angle);
    add(copper,new T.CylinderGeometry(.087,.087,14.7,8),11.17*sx,7.44,-47.4+11.17*cz);
    add(copper,new T.CylinderGeometry(.22,.09,.46,8),11.41*sx,14.87,-47.4+11.41*cz);
  }
  // Northeast sacristy, footprint from the re-entrant corner of way 24059735.
  const sx=-14.53,sz=-38.2;
  box(brick,sx,2.1,sz,4.76,4.7,4.08);
  box(stone,sx,4.42,sz,5.02,.29,4.32);
  box(copper,sx,4.64,sz,5.16,.19,4.45);
  add(dark,new T.CylinderGeometry(2.07,2.07,.42,24),sx,4.91,sz);
  add(copper,new T.SphereGeometry(2.15,24,10,0,Math.PI*2,0,Math.PI/2)
    .scale(1,.79,1),sx,5.1,sz);
  add(copper,new T.CylinderGeometry(.08,.15,.55,8),sx,7,sz);
  add(copper,new T.SphereGeometry(.16,10,6),sx,7.33,sz);
  box(dark,sx,2.12,-40.3,1.48,2.34,.14);
  for(const dx of [-.36,0,.36])box(stone,sx+dx,2.12,-40.39,.05,2.34,.05);
  box(stone,sx,2.48,-40.39,1.5,.06,.05);
  box(stone,sx,.87,-40.42,1.77,.16,.32);
  box(dark,-16.96,1.68,sz,.15,3.3,1.6);
  box(stone,-17.04,3.45,sz,.36,.19,1.96);
  // Apse bays sit tangent to the curved wall.
  function bay(x:number,z:number,angle:number,choir:boolean,aboveDoor=false){
    const s=Math.sin(angle),c=Math.cos(angle);
    function detail(m:T.Material,g:T.BufferGeometry,u:number,y:number,r:number){
      add(m,g,x+u*c+r*s,y,z-u*s+r*c,angle);
    }
    function strip(m:T.Material,u:number,y:number,r:number,w:number,h:number){
      detail(m,new T.BoxGeometry(w,h,.09),u,y,r);
    }
    detail(stone,new T.RingGeometry(.8,1,24),0,12.25,.13);
    detail(dark,new T.CircleGeometry(.81,24),0,12.25,.11);
    for(let i=0;i<4;i++)
      detail(brick,new T.BoxGeometry(.055,1.6,.05).rotateZ(i*Math.PI/4),0,12.25,.16+i*.01);
    if(choir){
      detail(stone,new T.RingGeometry(1.48,1.65,20,1,0,Math.PI),0,9,.11);
      for(const u of [-1.565,1.565])strip(stone,u,5,.11,.17,8);
    }else{
      detail(dark,new T.CircleGeometry(1,16,0,Math.PI),0,9,.12);
      if(!aboveDoor){
        strip(dark,0,2.4,.11,2,1.65);
        strip(stone,0,1.52,.17,2.25,.15);
      }
    }
    const bottom=choir?2.45:aboveDoor?5.4:4.7,top=choir?8.55:9;
    strip(dark,0,(bottom+top)/2,.1,2,top-bottom);
    for(const u of [-.6,-.2,.2,.6])strip(brick,u,(bottom+top)/2,.17,.045,top-bottom);
    for(let y=bottom+.75;y<=top;y+=.75)strip(brick,0,y,.19,2,.05);
    strip(stone,0,bottom-.09,.21,2.35,.18);
  }
  for(let i=-3;i<=3;i++){
    const angle=Math.PI+i*Math.PI/8;
    bay(11*Math.sin(angle),-47.4+11*Math.cos(angle),angle,true);
  }
  for(const side of [-1,1]){
    add(copper,new T.BoxGeometry(12.95,.32,36.8).rotateZ(-side*.16),side*6.35,16,-30.7);
    add(copper,new T.BoxGeometry(41.55,.29,7.85).rotateX(side*.26),0,15.46,-29.2+side*3.8);
    for(const z of [-3.24,-9.6]){
      for(const h of [4,10]){
        box(stone,side*(width/2+.08),h,z,.25,4.1,2.8);
        box(dark,side*(width/2+.22),h,z,.14,3.55,2.25);
        box(stone,side*(width/2+.33),h,z,.1,3.55,.09);
      }
    }
    for(const z of [-15.1,-19.7,-39.4,-45.5])bay(side*12.25,z,side*Math.PI/2,z< -36);
    portal(side*20.45,-29.2,side*Math.PI/2);
    portal(side*16.36,-22.05,0);
    for(const u of [14.4,18.3])bay(side*u,-22.05,0,false,true);
    for(const z of [-33.7,-24.7])bay(side*20.45,z,side*Math.PI/2,false);
    for(const u of [14.4,18.3])bay(side*u,-36.35,Math.PI,false);
  }

  box(brick,0,24.38,-6.4,11.8,11.24,12.8);
  box(stone,0,30,-6.4,12.65,.55,13.54);
  box(copper,0,30.4,-6.4,12.95,.34,13.8);
  const radius=4.74;
  add(copper,new T.CylinderGeometry(radius,radius,6.7,8,1,false,Math.PI/8),0,33.85,-6.4);
  for(const y of [30.74,37.14])
    add(dark,new T.CylinderGeometry(5,5,.25,8,1,false,Math.PI/8),0,y,-6.4);
  for(let i=0;i<4;i++){
    const angle=i*Math.PI/2,s=Math.sin(angle),c=Math.cos(angle);
    panel(s*5.96,24.23,-6.4+c*6.46,i%2?12.8:11.8,10.9,327,645,636,970,angle);
    panel(s*4.44,33.9,-6.4+c*4.44,3.66,6.49,400,351,557,550,angle);
  }
  add(copper,new T.SphereGeometry(4.79,24,10,0,Math.PI*2,0,Math.PI/2).scale(1,.54,1),0,37.14,-6.4);
  add(dark,new T.CylinderGeometry(1.34,1.34,2.35,12),0,40.46,-6.4);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    box(copper,1.35*Math.sin(a),40.52,-6.4+1.35*Math.cos(a),.21,2.3,.21);
  }
  add(copper,new T.SphereGeometry(1.55,16,8).scale(1,.61,1),0,41.72,-6.4);
  box(gold,0,43.23,-6.4,.15,1.8,.15);
  box(gold,0,43.57,-6.4,1.08,.14,.15);
  for(const [m,parts] of batches){
    const geometry=mergeGeometries(parts.map(g=>g.index?g.toNonIndexed():g));
    root.add(new T.Mesh(geometry,m));
  }
  return root;
}
