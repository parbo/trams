import * as T from 'three';
import {air,skyLight} from './weather';

function texture(width:number,height:number,paint:(ctx:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  paint(canvas.getContext('2d')!);
  const map=new T.CanvasTexture(canvas);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

const finishes=[
  ['#ad654c','#f0dec1','#265957'],
  ['#d6b780','#f6ebd6','#733a35'],
  ['#bdc4b8','#f4e9d7','#26445c'],
  ['#885549','#dcc2a7','#415247'],
  ['#d6c6b6','#fff5dc','#854f3b'],
];

function facade(index:number){
  const [wall,stone,awning]=finishes[index];
  const map=texture(512,2048,c=>{
    function rect(color:string,x:number,y:number,w:number,h:number){
      c.fillStyle=color;c.fillRect(x,y,w,h);
    }
    rect(wall,0,0,512,2048);
    if(index%3===0){
      for(let y=0;y<2048;y+=5){
        rect('#ffffff30',0,y,512,1);
        for(let x=(y%10)*3;x<512;x+=30)rect('#ffffff30',x,y,1,5);
      }
    }
    for(let floor=0;floor<16;floor++){
      const y=1920-floor*128;
      rect('#34231a43',0,y,512,4);
      rect(stone,0,y+4,512,3);
      if(floor===0){
        rect(awning,0,y,512,128);
        for(let i=0;i<5;i++){
          const x=i*102;
          rect('#172834',x+6,y+32,92,90);
          rect('#455f68',x+10,y+36,84,66);
          rect('#eab879',x+10,y+36,84,4);
          rect('#b9cbc255',x+10,y+41,84,18);
          rect(awning,x+50,y+32,4,91);
        }
        rect('#172834',12,y+25,68,103);
        rect('#698187',19,y+33,54,67);
        rect(stone,63,y+81,3,17);
        rect('#0b19284a',0,y+23,512,10);
        rect(stone,0,y+19,512,4);
        for(let i=0;i<7;i++)rect('#f8dfaf',183+i*20,y+6,10+i%4,y%3+7);
        continue;
      }
      for(let bay=0;bay<4;bay++){
        const w=index===2?90:65;
        const x=bay*128+(128-w)/2;
        rect('#3c281c55',x-6,y+23,w+13,83);
        rect(stone,x-4,y+19,w+8,83);
        rect('#213542',x,y+23,w,74);
        rect((bay+floor*7+index)%13===0?'#e7b779':'#496472',x+3,y+26,w-6,64);
        rect('#a9c5cc60',x+3,y+26,w-6,20);
        rect(stone,x+w/2-2,y+22,4,76);
        rect(stone,x,y+46,w,3);
        rect(stone,x-9,y+100,w+18,5);
      }
    }
  });
  return new T.MeshStandardMaterial({map,roughness:.86});
}

export class Streetscape {
  private walls=finishes.map((_,i)=>facade(i));
  private roof=new T.MeshStandardMaterial({roughness:.8,map:texture(128,128,c=>{
    c.fillStyle='#565e63';c.fillRect(0,0,128,128);
    for(let x=0;x<128;x+=16){
      c.fillStyle='#333e45';c.fillRect(x,0,2,128);
      c.fillStyle='#7d8587';c.fillRect(x+2,0,1,128);
    }
  })});
  readonly water=new T.ShaderMaterial({
    uniforms:{...air,seconds:{value:0}},side:T.DoubleSide,
    vertexShader:`
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:skyLight+`
      uniform float seconds;
      varying vec3 world;
      void main(){
        vec2 p=world.xz;
        vec3 viewDir=normalize(cameraPosition-world);
        float t=seconds;
        p+=vec2(sin(p.y*.28+t*.48)+cos(p.x*.17-t*.21),
                cos(p.x*.33+t*.28)+sin(p.y*.13+t*.37))*1.8;
        float swell=.52*sin(dot(p,vec2(.65,.39))+t*.78)
                   +.48*cos(dot(p,vec2(-.34,.77))-t*.65);
        float chop=sin(dot(p,vec2(-1.28,2.4))+swell*1.6-t*1.6);
        float detail=sin(dot(p,vec2(4.5,8.2))+chop*1.4+t*2.7);
        float d=distance(cameraPosition,world);
        float fade=1.-smoothstep(.24,2.8,length(fwidth(p)));
        chop*=fade;
        float wave=.55*swell+.32*chop+.13*detail*(1.-smoothstep(25.,130.,d));
        wave*=1.-smoothstep(65.,400.,d);
        vec3 n=normalize(vec3(.09*wave,1.,.04*chop+.03*swell));
        float fresnel=pow(1.-clamp(dot(n,viewDir),0.,1.),3.);
        vec3 reflected=reflect(-viewDir,n);
        vec3 water=mix(vec3(.026,.092,.115),overcast(reflected),.59*fresnel+.12*wave+.14);
        float glint=pow(max(0.,dot(reflected,lightDir)),68.);
        water+=vec3(.26,.26,.23)*glint*fade;
        gl_FragColor=vec4(mix(water,horizon,smoothstep(320.,1250.,d)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  owns(m:T.Material){return m===this.water||m===this.roof||this.walls.some(w=>w===m)}

  building(shape:T.Shape,height:number,hash:number,foundation:number){
    // Keep windows at their original heights and extend a solid plinth
    // below sloping lots, all within the existing wall draw.
    const g=new T.ExtrudeGeometry(shape,{depth:2,steps:2,bevelEnabled:false});
    g.rotateX(-Math.PI/2);
    const pos=g.getAttribute('position'),uv=g.getAttribute('uv');
    for(let i=0;i<pos.count;i++){
      const level=Math.round(pos.getY(i));
      pos.setY(i,level===0?-foundation:level===1?0:height);
    }
    const floors=Math.max(1,Math.min(16,Math.round(height/3.25)));
    for(const group of g.groups){
      const end=group.start+group.count;
      if(group.materialIndex===0){
        for(let i=group.start;i<end;i++)uv.setXY(i,pos.getX(i)/5,pos.getZ(i)/5);
        continue;
      }
      // Each wall is a pair of triangles. Fit complete window bays to the edge.
      for(let i=group.start;i<end;i+=6){
        if(pos.getY(i)<0){
          for(let j=i;j<i+6;j++)uv.setXY(j,.55,.09);
          continue;
        }
        const x=pos.getX(i),z=pos.getZ(i);
        const length=Math.hypot(pos.getX(i+1)-x,pos.getZ(i+1)-z);
        const bays=Math.max(1,Math.round(length/3));
        for(let j=i;j<i+6;j++){
          const side=Math.hypot(pos.getX(j)-x,pos.getZ(j)-z)>.001?1:0;
          uv.setXY(j,side*bays/4,pos.getY(j)/height*floors/16);
        }
      }
    }
    return new T.Mesh(g,[this.roof,this.walls[hash%this.walls.length]]);
  }
}
