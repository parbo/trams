import * as T from 'three';
import {air,skyLight} from './weather';

// Use the same sky as the harbour. The reflection below the horizon is
// an approximation, so no additional camera or scene pass is required.
export function glazePlatinan(building:T.Object3D){
  const glass=new T.ShaderMaterial({
    uniforms:air,
    vertexShader:`
      varying vec3 local,eyeRay,faceNormal;
      void main(){
        local=position;
        eyeRay=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
        faceNormal=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      ${skyLight}
      varying vec3 local,eyeRay,faceNormal;
      void main(){
        vec3 n=normalize(faceNormal);
        vec3 viewDir=normalize(eyeRay);
        vec3 reflected=reflect(viewDir,n);
        vec2 tangent=normalize(vec2(-n.z,n.x)+vec2(.0001));
        vec2 uv=vec2(dot(local.xz,tangent)/1.62,(local.y-4.)/3.8);
        vec2 width=max(fwidth(uv),vec2(.0001));
        vec2 edge=abs(fract(uv+.5)-.5);
        vec2 frame=smoothstep(vec2(.019,.015)-width*.5,vec2(.024,.024)+width*.5,edge);
        vec2 cell=floor(uv);
        float noise=fract(sin(dot(cell,vec2(67.1,19.7)))*341.12);
        float fresnel=pow(1.-clamp(-dot(viewDir,n),0.,1.),3.);
        float sky=smoothstep(-.09,.12,reflected.y+.03*(noise-.5));
        vec3 environment=mix(vec3(.11,.145,.16),overcast(reflected),sky);
        float shadow=smoothstep(.04,.25,fract(uv.y));
        vec3 interior=mix(vec3(.025,.055,.067),vec3(.076,.124,.15),noise)*(.48+.52*shadow);
        if(noise>.935)interior+=vec3(.24,.15,.06)*shadow;
        vec3 pane=mix(interior,environment*vec3(.67,.87,1.),.29+.48*fresnel+.13*noise);
        vec3 colour=mix(vec3(.025,.044,.055),pane,frame.x*frame.y);
        if(abs(n.y)>.9)colour=vec3(.13,.16,.17);
        gl_FragColor=vec4(mix(colour,horizon,1.-exp(-.0000021904*dot(eyeRay,eyeRay))),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  building.traverse(obj=>{
    if(obj instanceof T.Mesh&&obj.material.name==='platinum'){
      obj.material.dispose();
      obj.material=glass;
    }
  });
}
