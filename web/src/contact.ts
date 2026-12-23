import * as T from 'three';
import type {Vehicle} from './vehicle.ts';

// A single instanced draw supplies the tight occlusion under wheels and
// shoes even when the blocker is off-screen or temporal effects are off.
export class GroundContact {
  private quad=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  private material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetUnits:-8,
    vertexShader:`
      varying vec2 footprint;
      void main(){
        footprint=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 footprint;
      void main(){
        vec2 p=abs(footprint);
        vec2 edge=1.-smoothstep(vec2(.26,.55),vec2(1.),p);
        gl_FragColor=vec4(.008,.013,.018,.58*edge.x*edge.y);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  mesh=new T.InstancedMesh(this.quad,this.material,256);
  private pose=new T.Matrix4();
  private scale=new T.Vector3();
  constructor(){this.mesh.frustumCulled=false;this.mesh.count=0}
  private add(width:number,length:number,lift:number){
    if(this.mesh.count>=this.mesh.instanceMatrix.count)return;
    this.pose.scale(this.scale.set(width,1,length));
    this.pose.elements[13]+=lift;
    this.mesh.setMatrixAt(this.mesh.count++,this.pose);
  }
  begin(cars:T.InstancedMesh,people:T.Object3D[]){
    this.mesh.count=0;
    for(let i=0;i<cars.count;i++){
      cars.getMatrixAt(i,this.pose);
      this.add(2.85,5.55,.026);
    }
    for(const person of people)if(person.visible){
      this.pose.makeTranslation(person.position);
      this.add(.87,.64,.018);
    }
    this.mesh.instanceMatrix.needsUpdate=true;
  }
  tram(tram:Vehicle){
    if(!tram.root.visible)return;
    tram.cars.forEach((car,i)=>{
      this.pose.makeRotationFromQuaternion(car.quaternion).setPosition(car.position);
      this.add(4.1,i===1?10:12.4,.065);
    });
  }
}
