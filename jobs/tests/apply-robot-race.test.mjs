import{test}from'node:test';import assert from'node:assert/strict';import{waitRobot}from'../lib/apply/robot.mjs';
test('custom challenge disappearing between reads returns its current state',async()=>{
 let reads=0;const frame={url:()=> 'https://fictional.example/form',evaluate:async()=>++reads===1?{box:true,filled:true}:null,locator:()=>({count:async()=>0})};const page={frames:()=>[frame]};
 const result=await waitRobot(page,{ms:1000,every:10,grace:50});assert.equal(result.state,'none');assert.equal(result.moved,false);assert.ok(reads>=3);
});
