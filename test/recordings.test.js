import test from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {arrange,newRound} from "../src/lanes.js";
import {loadRecord} from "../src/records.js";

const root = new URL("../offline/records/", import.meta.url);
const path = new URL("catalog.json",root);
const records = existsSync(path) && JSON.parse(readFileSync(path,"utf8"));
for(const [record,duration] of Object.entries({original:60,roof:60,metro:67,sunday:60})){
  test(record+" pairs its lossless recording with three playable, distinct charts", {skip:!records},()=>{
    const track={record,...records[record]};
    const clip=readFileSync(new URL(record+".flac",root));
    assert.equal(createHash("sha256").update(clip).digest("hex"),track.sha256);
    assert.equal(clip.toString("ascii",0,4),"fLaC");
    assert.equal(clip.readUIntBE(18,3) >>> 4,44100);
    assert.equal(clip.readUIntBE(21,5) % 2**36,44100*duration);
    assert.equal(track.duration,duration);
    const peaks=new Set(track.events.map(([ms])=>ms/1000));
    let previous=0;
    const patterns=new Set();
    for(const level of ["easy","normal","hard"]){
      const chart=arrange(track,level);
      const times=new Set(chart.map(n=>n.at));
      assert.ok(times.size>previous);
      previous=times.size;
      assert.ok(chart[0].at>=1.5 && chart[0].at<4);
      assert.ok(chart.at(-1).at>duration-6);
      assert.equal(new Set(chart.map(n=>n.lane)).size,4);
      assert.equal(times.size===chart.length,level!=="hard");
      patterns.add(chart.slice(0,14).map(n=>n.lane).join(""));
      const round=newRound(chart);
      const last=[-1,-1,-1,-1];
      let prior=0;
      for(const {at,lane} of chart){
        assert.ok(peaks.has(at) && at>=prior && at<=duration-.22);
        assert.ok(at-last[lane]>=.39);
        assert.equal(round.tap(lane,at),"Perfect");
        last[lane]=prior=at;
      }
      round.expire(duration);
      assert.equal(round.stats.life,100);
      assert.equal(round.grade(),"SSS");
      assert.equal(round.stats.hit,chart.length);
      console.log(record,level,chart.length,"notes",times.size,"attacks");
    }
    assert.equal(patterns.size,3);
  });
}
test("a missing or mismatched clip cannot start on the wrong map",async t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,"location");
  Object.defineProperty(globalThis,"location",{value:{protocol:"http:"},configurable:true});
  t.after(()=>{if(original)Object.defineProperty(globalThis,"location",original);else delete globalThis.location;});
  const track={record:"metro",duration:67,sha256:"test"},signal=new AbortController().signal;
  const context={decodeAudioData:async()=>({duration:60})};
  const mock=t.mock.method(globalThis,"fetch",async()=>({ok:false}));
  await assert.rejects(loadRecord(context,track,signal),/unavailable/);
  mock.mock.mockImplementation(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(4)}));
  await assert.rejects(loadRecord(context,track,signal),/duration/);
});
