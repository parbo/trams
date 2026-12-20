import assert from 'node:assert/strict';
import {roadMesh,roadStyle} from '../src/roads.ts';

const major={highway:'secondary',lanes:'3'};
assert(roadStyle(major).width>roadStyle({highway:'secondary',lanes:'2'}).width);
assert.equal(roadStyle({...major,width:'8.5'}).width,8.5);
assert.equal(roadStyle({highway:'footway'}).width,2.5);
assert.equal(roadStyle({...major,tunnel:'yes'}),undefined);
assert.equal(roadStyle({highway:'corridor'}),undefined);
const grade=(x,y)=>2+.01*x+.02*y;
const path=[[0,0],[0,0],[0,20],[20,20]];
const mesh=roadMesh(path,major,grade);
const {position,lane}=mesh.geometry.attributes;
assert.equal(position.count,27);
for(let i=0;i<position.count;i++){
  assert.equal(lane.getX(i),(i%3)*1.5);
  assert.equal(lane.getZ(i),3);
  assert(Math.abs(grade(position.getX(i),-position.getZ(i))-position.getY(i))<1e-5);
}
assert.equal(lane.getY(position.count-1)-lane.getY(0),40);
assert.equal(roadMesh(path,{highway:'path'},grade).geometry.attributes.lane,undefined);
assert.equal(roadMesh([[0,0],[0,0]],major,grade),undefined);
