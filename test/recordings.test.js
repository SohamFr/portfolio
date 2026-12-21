import test from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {arrange,newRound} from "../src/lanes.js";
import {loadRecord, playbackGain} from "../src/records.js";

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
const levels = ["easy","normal","hard"];
test("harder charts retain the exact earlier hits, including the final bars", {skip:!records}, () => {
  // Independent landmarks in the FLACs. Metro repeats the same 73,500-sample
  // drum loop even when the vocal is louder than the percussion.
  const landmarks = {
    original: [3954,4993,6011,20244,35996,36511,51769,52277,53029,54835],
    roof: [3727,9020,16412,23789,33267,34191,40653,48038,55422,59578],
    metro: Array.from({length:39}, (_,i) => 2731 + i * 73500 / 44.1),
  };
  for (const [record, hits] of Object.entries(landmarks)) {
    const track = {record, ...records[record]};
    let prior = new Set();
    for (const level of levels) {
      const chart = arrange(track,level);
      const times = new Set(chart.map(({at}) => Math.round(at * 1000)));
      for (const t of prior) assert.ok(times.has(t), record+" shifted a beat at "+t);
      for (const t of hits)
        assert.ok(chart.some(({at}) => Math.abs(at * 1000 - t) <= 5), record+" missing hit at "+t);
      prior = times;
    }
  }
});

test("Sunday preserves every note time and lane from the original charts", {skip:!records}, () => {
  const expected = [
    "7743b42f7a019ad41d2becf7f6ee9a8a05f7d86f97b600186621fc5f472c3cd7",
    "610bb804de297eebdc1ac630bff4b4db3a3afbd99892256ed0cd5391dc369eb6",
    "066b3208e686d0fed99b140194bd9362fa2a7ddd79145699e8d00c9c9bf62d5c",
  ];
  levels.forEach((level,i) => {
    const notes = arrange({record:"sunday",...records.sunday},level);
    assert.equal(createHash("sha256").update(JSON.stringify(notes)).digest("hex"),expected[i]);
  });
});

test("the four recordings match loudness without boosting peaks or changing imports", {skip:!records}, () => {
  // Integrated LUFS and true peak dB measured on the trimmed audio with fades.
  const measurements = {original:[-12.35,-.53],roof:[-9.39,.02],metro:[-10.91,.09],sunday:[-13.93,-4.82]};
  for (const [record,[lufs,peak]] of Object.entries(measurements)) {
    const db = 20 * Math.log10(playbackGain({record,...records[record]}));
    assert.ok(Math.abs(lufs + db + 16) < .1);
    assert.ok(peak + db < -3);
  }
  assert.equal(playbackGain({}),.82);
});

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
