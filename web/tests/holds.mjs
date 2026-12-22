import assert from 'node:assert/strict';
import {Holds,WalkHolds} from '../src/holds.ts';

const walk=new WalkHolds();
walk.press(1,true);
walk.press(2,true);
walk.release(1);
walk.release(1);
assert.equal(walk.direction,1);
walk.press('s',false);
assert.equal(walk.direction,0);
walk.release(2);
assert.equal(walk.direction,-1);
walk.clear();
assert.equal(walk.direction,0);
walk.press(3,false);
walk.release('s');
assert.equal(walk.direction,-1);

const hold=new Holds();
assert(hold.change(1,true));
assert(!hold.change('key',true));
assert(!hold.change(1,false));
assert(!hold.change(1,false)); // lostpointercapture after pointerup
assert(hold.active);
assert(hold.change('key',false));
assert(!hold.active);
hold.change('pad',true);
hold.change(2,true);
hold.clear(); // pause or restart
assert(!hold.active);
assert(hold.change(3,true));
assert(!hold.change(2,false));
assert(hold.active);
