import test from 'node:test';import assert from 'node:assert/strict';
import {actionPose,actionDuration} from '../preview/domain/PetAction.js';
test('interactions settle to neutral and fall has a lying-down interval',()=>{
 for(const action of ['pet','feed','dizzy']){
  const p=actionPose(action,actionDuration(action)/1000);
  for(const value of Object.values(p))assert.ok(Math.abs(value)<1e-9);
 }
 assert.ok(actionPose('dizzy',2).tilt>1.2);
 assert.equal(actionPose('feed',2).bowl,1);
 assert.ok(actionPose('pet',1).soften>.9);
});
