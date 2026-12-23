import * as T from 'three';

type Point=[number,number];
export type Waters=Point[][][];

// Land and water use the same local metre coordinates. The coarse terrain
// lattice is clipped at the actual bank instead of descending into the river.
export function shoreline(waters:Waters,width:number,height:number,cutting?:Point[]){
  const scale=1.5,w=Math.ceil(width*scale),h=Math.ceil(height*scale);
  const pixels=new Uint8Array(w*h).fill(255);
  const edges=new Map<string,[Point,Point]>();
  function raster(rings:Point[][],fill:number){
    const scan:number[][]=Array.from({length:h},()=>[]);
    for(const ring of rings){
      for(let i=1;i<ring.length;i++){
        const a=ring[i-1],b=ring[i];
        const [x,y]=a,[u,v]=b;
        if(fill===0&&Math.max(x,u)>=0&&Math.min(x,u)<=width&&Math.max(y,v)>=0&&Math.min(y,v)<=height){
          const key=x<u||x===u&&y<v?a+';'+b:b+';'+a;
          // Two adjoining water polygons share an open channel, not a wall.
          if(!edges.delete(key))edges.set(key,[a,b]);
        }
        const start=Math.max(0,Math.ceil(Math.min(y,v)*scale-.5));
        const end=Math.min(h,Math.ceil(Math.max(y,v)*scale-.5));
        for(let j=start;j<end;j++)
          scan[j].push((x+((j+.5)/scale-y)*(u-x)/(v-y))*scale);
      }
    }
    scan.forEach((xs,j)=>{
      xs.sort((a,b)=>a-b);
      for(let i=1;i<xs.length;i+=2){
        const left=Math.max(0,Math.ceil(xs[i-1]-.5)),right=Math.min(w,Math.ceil(xs[i]-.5));
        if(right>left)pixels.fill(fill,j*w+left,j*w+right);
      }
    });
  }
  for(const rings of waters)raster(rings,0);
  // Both voids discard the terrain fragment. Only water gets quay walls
  // and a below-water ground sample for adjacent scenery.
  if(cutting)raster([cutting],64);
  const mask=new T.DataTexture(pixels,w,h,T.RedFormat);
  mask.needsUpdate=true;
  const wet=(x:number,y:number)=>x>=0&&x<width&&y>=0&&y<height&&
    pixels[Math.floor(y*scale)*w+Math.floor(x*scale)]===0;
  return {mask,edges,wet};
}

export function quayWall(shore:ReturnType<typeof shoreline>,width:number,height:number,
                         elevation:(x:number,y:number)=>number){
  const vertices:number[]=[],uv:number[]=[],index:number[]=[];
  function quad(a:number[],b:number[],c:number[],d:number[],u:number,v:number,l:number,r:number){
    const n=vertices.length/3;
    vertices.push(...a,...b,...c,...d);
    uv.push(u,l,v,r,v,-.48,u,-.48);
    index.push(n,n+1,n+2,n,n+2,n+3);
  }
  for(const [[x,y],[u,v]] of shore.edges.values()){
    const dx=u-x,dy=v-y,len=Math.hypot(dx,dy);
    if(len<.01)continue;
    const count=Math.ceil(len/3.5);
    for(let i=0;i<count;i++){
      const a=x+dx*i/count,b=y+dy*i/count,c=x+dx*(i+1)/count,d=y+dy*(i+1)/count;
      if(Math.min(a,c,b,d)<1||Math.max(a,c)>width-1||Math.max(b,d)>height-1)continue;
      const l=elevation(a,b)+.16,r=elevation(c,d)+.16;
      const s=len*i/count,t=len*(i+1)/count;
      quad([a,l,-b],[c,r,-d],[c,-.48,-d],[a,-.48,-b],s,t,l,r);
      // Cap the edge across the sub-metre mask tolerance. Extend slightly
      // beyond each end so neighbouring coping blocks meet around bends.
      const nx=-dy/len,ny=dx/len;
      function cap(q:number,z:number,extension:number,side:number){
        return [q+ny*extension+nx*side,-z+nx*extension-ny*side];
      }
      const corners=[cap(a,b,-.06,-.57),cap(c,d,.06,-.57),cap(c,d,.06,.57),cap(a,b,-.06,.57)];
      const n=vertices.length/3;
      for(const drop of [0,.19])corners.forEach(([px,pz],j)=>{
        vertices.push(px,(j===0||j===3?l:r)-drop,pz);
        uv.push(j===0||j===3?s:t,drop?11:12);
      });
      index.push(n,n+1,n+2,n,n+2,n+3);
      for(let j=0;j<4;j++){
        const k=n+j,m=n+(j+1)%4;
        index.push(k,k+4,m,m,k+4,m+4);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,
    vertexShader:`
      varying vec2 stone;
      varying float range;
      void main(){
        stone=uv;
        vec4 p=modelViewMatrix*vec4(position,1.);
        range=length(p.xyz);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 stone;
      varying float range;
      void main(){
        bool cap=stone.y>10.;
        vec2 p=vec2(stone.x/1.26,stone.y/.47);
        vec2 aa=max(fwidth(p),vec2(.001));
        p.x+=cap?0.:.5*mod(floor(p.y),2.);
        float noise=fract(sin(dot(floor(p),vec2(36.51,78.18)))*131.71);
        vec2 joint=abs(fract(p+.5)-.5);
        vec2 mortar=smoothstep(vec2(.012),vec2(.012)+aa,joint);
        float shade=mortar.x*(cap?1.:mortar.y);
        shade=mix(shade,.87,smoothstep(.04,.44,aa.x+aa.y));
        vec3 granite=mix(vec3(.104,.119,.122),vec3(.225,.216,.193),noise);
        granite*=.53+.47*smoothstep(.02,.84,stone.y);
        vec3 color=mix(vec3(.041,.045,.047),cap?vec3(.39,.385,.35):granite,shade);
        gl_FragColor=vec4(mix(color,vec3(.65,.694,.694),1.-exp(-.0000021904*range*range)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  return new T.Mesh(g,material);
}
