import test from "node:test";
import assert from "node:assert/strict";
import { lighting, followSpot, spotlight } from "../src/live.js";
import { cached, feeds, projects } from "../server/feeds.mjs";

test("ambient cues change locally and cross midnight smoothly", () => {
  const at = (hour, minute = 0) => lighting(new Date(2026,11,14,hour,minute));
  assert.notDeepEqual(at(12).rgb,at(0).rgb);
  assert.ok(at(12).grain < at(0).grain);
  assert.ok(at(18).angle > at(7).angle);
  assert.deepEqual(at(23,59).rgb,at(0).rgb);
  for (let i=0; i<1440; ++i) {
    const { rgb, grain, angle } = at(0,i);
    assert.ok(rgb.every(v => v >= 0 && v <= 255));
    assert.ok(Number.isFinite(angle) && grain > .5 && grain < 1.5);
  }
});

test("spotlight narrows in motion then recovers, consistently at 30 and 120 Hz", () => {
  const follow = hz => {
    const s = spotlight(.2,.4,true);
    for(let i=0;i<hz/10;i++) followSpot(s,.85,.7,1/hz,false);
    assert.ok(s.x > .2 && s.x < .8 && s.size < .9);
    const x = s.x;
    for(let i=0;i<2*hz;i++) followSpot(s,.85,.7,1/hz,false);
    assert.ok(Math.abs(s.x-.85)<.001 && s.size>.999);
    return x;
  };
  assert.ok(Math.abs(follow(30)-follow(120))<1e-6);
  const s = spotlight(.5,.5,false);
  assert.ok(s.size < .4);
  followSpot(s,.6,.4,.01,true);
  assert.deepEqual(s,spotlight(.6,.4,true));
});

test("only selected public repositories are exposed, with language fallback",async()=>{
  const calls = [];
  const request = async url => {
    calls.push(url);
    if(url.includes("/users/")) return Response.json([
      {full_name:"SohamFr/Viraasat",private:true},
      {full_name:"Another/Atlas"},
      {full_name:"SohamFr/Other"},
      {full_name:"SohamFr/Atlas",language:"TypeScript",pushed_at:"2026-08-01",stargazers_count:2},
      {full_name:"SohamFr/Aegis",language:"Python"}
    ]);
    if(url.includes("/Atlas/")) return Response.json({CSS:20,TypeScript:500,Python:90});
    return new Response(null,{status:403});
  };
  const data = await projects(request);
  assert.equal(calls.length,3);
  assert.deepEqual(data.map(r=>r.name),["Atlas","Aegis"]);
  assert.deepEqual(data[0].languages,["TypeScript","Python","CSS"]);
  assert.equal(data[0].stars,2);
  assert.equal(data[0].pushed,"2026-08-01");
  assert.deepEqual(data[1].languages,["Python"]);
});

test("concurrent updates share one fetch and retain the last result on an outage",async()=>{
  let calls=0;
  const get=cached(async()=>{ if(++calls>1) throw Error(); return ["Atlas"]; },0,last=>last);
  const results=await Promise.all([get(),get(),get()]);
  assert.equal(calls,1);
  assert.deepEqual(results[0],["Atlas"]);
  assert.deepEqual(await get(),["Atlas"]);
  assert.deepEqual(await get(),["Atlas"]);
  assert.equal(calls,2);
});

test("the reserved music endpoint is empty and never contacts Spotify",async()=>{
  let status;
  const route=feeds(()=>assert.fail("Unexpected network request"));
  await route({url:"/api/listening",method:"GET"},{writeHead(code){status=code;return this;},end(){}});
  assert.equal(status,204);
});

test("the cursor window uses the smaller radius at full hover", () => {
  const s = spotlight(.5,.5,true);
  for (let i=0;i<90;i++) followSpot(s,.5,.5,1/60,false,.72);
  assert.ok(Math.abs(s.size-.72)<.001);
  for (let i=0;i<90;i++) followSpot(s,.5,.5,1/60,false);
  assert.ok(s.size>.999);
});
