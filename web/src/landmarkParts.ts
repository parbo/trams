import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Bake a whole landmark into one vertex-coloured draw.
export class Parts {
  private pieces:T.BufferGeometry[]=[];
  add(color:number,g:T.BufferGeometry,x:number,y:number,z:number,yaw=0){
    const piece=g.index?g.toNonIndexed():g;
    piece.rotateY(yaw).translate(x,y,z);
    const tint=new T.Color(color),n=piece.attributes.position.count;
    const rgb=new T.BufferAttribute(new Float32Array(3*n),3);
    for(let i=0;i<n;i++)rgb.setXYZ(i,tint.r,tint.g,tint.b);
    piece.setAttribute('color',rgb);
    this.pieces.push(piece);
  }
  box(color:number,x:number,y:number,z:number,w:number,h:number,d:number,yaw=0){
    this.add(color,new T.BoxGeometry(w,h,d),x,y,z,yaw);
  }
  mesh(name:string){
    const geometry=mergeGeometries(this.pieces);
    const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.82}));
    mesh.name=name;
    return mesh;
  }
}
