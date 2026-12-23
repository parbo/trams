import * as T from 'three';
import {air,skyLight} from './weather.ts';

// One continuous curtain wall on the mapped, slightly bent footprint.
export function glasiaren(shape:T.Shape,base:number){
  const height=20;
  const geometry=new T.ExtrudeGeometry(shape,{depth:height+6,bevelEnabled:false});
  geometry.rotateX(-Math.PI/2);
  geometry.translate(0,-6,0);
  const pos=geometry.getAttribute('position'),uv=geometry.getAttribute('uv');
  for(const group of geometry.groups){
    if(group.materialIndex!==1)continue;
    for(let i=group.start;i<group.start+group.count;i+=6){
      const x=pos.getX(i),z=pos.getZ(i);
      const distance=(j:number)=>Math.hypot(pos.getX(j)-x,pos.getZ(j)-z);
      const bays=Math.max(1,Math.round(distance(i+1)/2.5));
      for(let j=i;j<i+6;j++)uv.setXY(j,distance(j)>.001?bays:0,pos.getY(j)/4);
    }
  }
  const glass=new T.ShaderMaterial({
    uniforms:{...air},
    vertexShader:`
      varying vec3 world,wall;
      varying vec2 panel;
      void main(){
        panel=uv;
        wall=normal;
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:skyLight+`
      varying vec3 world,wall;
      varying vec2 panel;
      float frame(float p,float width){
        float pixel=max(.0001,fwidth(p));
        float halfWidth=max(width,pixel*.5);
        return (1.-smoothstep(halfWidth-pixel*.5,halfWidth+pixel*.5,abs(fract(p+.5)-.5)))
          *width/halfWidth;
      }
      void main(){
        vec3 viewDir=normalize(cameraPosition-world);
        vec3 reflection=reflect(-viewDir,normalize(wall));
        float grazing=1.-clamp(dot(viewDir,normalize(wall)),0.,1.);
        vec3 tint=mix(vec3(.09,.38,.48),vec3(.39,.48,.68),grazing);
        float y=fract(panel.y);
        float aa=min(.15,fwidth(panel.y));
        float windowBand=1.-smoothstep(.16-aa,.16+aa,abs(y-.5));
        float lit=step(.77,fract(sin(dot(floor(panel),vec2(4.27,8.13)))*425.7));
        vec3 interior=mix(vec3(.016,.038,.057),vec3(.63,.39,.17),lit);
        vec3 color=mix(tint,interior,windowBand);
        color=mix(color,overcast(reflection),.13+.47*grazing*grazing);
        color=mix(color,vec3(.76,.81,.82),max(frame(panel.x,.019),frame(panel.y*3.,.032)));
        if(panel.y<0.)color=vec3(.18,.21,.23);
        gl_FragColor=vec4(mix(color,horizon,1.-exp(-.0000021904*dot(cameraPosition-world,cameraPosition-world))),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(geometry,[new T.MeshStandardMaterial({color:0x556370}),glass]);
  mesh.position.y=base;
  mesh.name='Glasiären';
  return mesh;
}
