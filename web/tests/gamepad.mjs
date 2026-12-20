import assert from 'node:assert/strict';
import {Controller,axes} from '../src/gamepad.ts';
import {Traction} from '../src/traction.ts';
const controller=new Controller();
const pad={mapping:'standard',connected:true,index:1,axes:[.05,-.05,0,0],
  buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
const poll=()=>controller.poll([null,pad]);
assert.equal(poll(),undefined);
assert.equal(poll().drive,undefined);
assert.equal(axes(pad).x,0);
pad.axes=[1,0,0,-.57];
assert.equal(poll().x,1);
assert(Math.abs(poll().drive-.5)<1e-6);
pad.buttons[6].value=.5225;
assert(Math.abs(poll().drive+.5)<1e-6);
pad.buttons[7].value=1;
assert(poll().drive<0);
pad.buttons[6].value=0;
assert.equal(poll().drive,1);
const drive=new Traction();
for(const action of ['brake','coast']){
  drive.set(poll().drive*4);
  controller.interlock();
  drive.manualStopControl(action,true);
  assert.equal(drive.notch,action==='brake'?-1:0);
  assert.equal(poll().drive,undefined);
  pad.axes[3]=pad.buttons[7].value=0;
  assert.equal(poll().drive,undefined);
  pad.buttons[7].value=1;
  assert.equal(poll().drive,1);
}
drive.set(-2.6);
drive.manualStopControl('brake',true);
assert.equal(drive.notch,-3);
controller.interlock();
assert.equal(poll().drive,undefined);
pad.axes[3]=pad.buttons[7].value=0;
poll();
pad.axes[3]=1;
assert.equal(poll().drive,-1);
pad.axes[3]=0;
assert.equal(poll().drive,0);
assert.equal(poll().drive,undefined);
for(const [i,name] of ['open','close','bell','camera','out','in','brake','power','map',
  'pause','centre','emergency','secure','quick','lever','enter'].entries()){
  pad.buttons[i].pressed=true;
  assert(poll().pressed(name));
  assert(!poll().pressed(name));
  assert(poll().held(name));
  pad.buttons[i].pressed=false;
  assert(poll().released(name));
}
pad.buttons[7].value=1;
controller.reset();
assert(!poll()&&!poll());
assert(controller.poll([]).disconnected);
pad.mapping='';
assert(!poll());
