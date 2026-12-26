// node --test tests/phone.mjs. The standard game and these checks need no Controller+ installation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { layout, phonePad } from '../phone/controls.mjs';

const keys=s=>Object.fromEntries(layout(s).keys);
const input=(...pressed)=>({axes:[1,-1,0.5,-0.5],buttons:Array.from({length:16},(_,i)=>Number(pressed.includes(i)))});

const neutral={axes:[0,0,0,0],buttons:Array(16).fill(0)};

test('Only the current controls are offered',()=>{
  assert.equal(keys({mode:'street'})[0],'Jump');
  assert.equal(keys({mode:'street',crouch:true}).crouch,'Stand');
  assert.equal(keys({mode:'flight'}).fly,'Land');
  assert.equal(keys({mode:'flight'})[1],'Descend');
  assert.equal(keys({mode:'swim'})[1],'Dive');
  assert.equal(keys({mode:'swim'}).camera,undefined);
  assert.equal(keys({mode:'camera'}).fly,undefined);
  assert.equal(keys({mode:'dinghy'})[7],undefined);
  assert.equal(keys({mode:'dinghy',manual:true})[7],'Haul in');
  const stern={mode:'dinghy',manual:true,astern:true};
  assert.ok(layout(stern).keys.length<=10);
  assert.equal(keys({...stern,menu:true}).dinghy,'Leave boat');
  assert.equal(keys({mode:'street',menu:true,paused:true}).pause,'Resume');
  assert.deepEqual(keys({mode:'busy'}),{});
});

test('A tap between frames jumps once. A disconnect cancels even that tap',()=>{
  const p=phonePad(), page=layout({mode:'street'});
  p.receive(neutral,'street',0); p.receive(input(0),'street',1); p.receive(input(),'street',10);
  assert.equal(p.read(page,20).buttons[0],1);
  assert.equal(p.read(page,30).buttons[0],0);
  p.receive(input(0),'street',40); p.clear();
  assert.equal(p.read(page,50),null);
  p.receive(input(),'street',60);
  assert.equal(p.read(page,70),null);
  p.receive(neutral,'street',80);
  assert.equal(p.read(page,90).buttons[0],0);
});

test('Disallowed holds, menu input and stale motion do not reach the game',()=>{
  const p=phonePad(), swim=layout({mode:'swim'});
  p.receive(neutral,'swim',0); p.receive(input(1,7),'swim',20);
  const a=p.read(swim,420);
  assert.deepEqual(a.axes,input().axes);
  assert.equal(a.buttons[1],1);
  assert.equal(a.buttons[7],undefined);
  assert.deepEqual(p.read(layout({menu:true}),500).axes,[0,0,0,0]);
  assert.equal(p.read(swim,1221),null);
});
