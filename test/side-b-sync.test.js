import test from "node:test";
import assert from "node:assert/strict";
import { sideBKeys } from "../src/side-b-keys.js";
import { audibleTime } from "../src/vinyl.js";
import { arrange, newRound } from "../src/lanes.js";
import { chart, singles, edition, jaipur } from "../src/music.js";

test("clock uses speaker timestamps, queued input, output latency and a plain fallback", () => {
  const audio = { currentTime: 10, outputLatency: .09,
    getOutputTimestamp: () => ({contextTime: 9.86, performanceTime: 975}) };
  assert.ok(Math.abs(audibleTime(audio, 990, 1000) - 9.875) < 1e-6);
  assert.ok(Math.abs(audibleTime(audio, undefined, 1000) - 9.885) < 1e-6);
  delete audio.getOutputTimestamp;
  assert.equal(audibleTime(audio, 1000, 1000), 9.91);
  assert.equal(audibleTime({currentTime: 10}, 0, 1000), 10);
  assert.equal(audibleTime({currentTime: .01, outputLatency:.2}, 0, 1000), 0);
});

test("editing swaps duplicates, reserves pause and escape, and saves only four key names", t => {
  let stored = '["d","d","f","k"]';
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis,"localStorage",{configurable:true, value:{
    getItem: () => stored, setItem: (_, value) => { stored = value; }
  }});
  t.after(() => {
    if (original) Object.defineProperty(globalThis,"localStorage",original);
    else delete globalThis.localStorage;
  });
  const nodes = {};
  const find = id => nodes[id] ??= { dataset:{}, setAttribute(k,v){ this[k]=v; } };
  const keys = sideBKeys(find);
  const press = key => keys.capture({key,preventDefault(){}});
  assert.deepEqual(keys.labels(), ["D","F","J","K"]);
  find("#remap").onclick();
  keys.select(0); press("f");
  assert.deepEqual(keys.labels(), ["F","D","J","K"]);
  keys.select(1); press(" "); press("Enter"); press("Escape");
  assert.deepEqual(keys.labels(), ["F","D","J","K"]);
  for(const [i,key] of ["a","1",";","ArrowLeft"].entries()){
    keys.select(i); press(key);
    assert.equal(keys.lane({key}),i);
  }
  keys.done();
  assert.equal(press("Escape"),false);
  assert.equal(find("#lane3").dataset.key,"←");
  assert.deepEqual(sideBKeys(find).labels(),["A","1",";","←"]);
  find("#remap").onclick();
  find("#reset-keys").onclick();
  assert.deepEqual(JSON.parse(stored),["d","f","j","k"]);
});

function recording(rate, beats, stereo) {
  const right = new Float32Array(rate*14);
  beats.forEach((at,i) => {
    const start = Math.round(at*rate);
    for(let j=0;j<rate*.09;j++) {
      const t = j/rate;
      right[start+j] += (i%2 ? .13 : .72) * Math.sin(2*Math.PI*(i%3 ? 82 : 3200)*t)*Math.exp(-35*t);
    }
  });
  const left = stereo === "inverted" ? right.map(x => -x) : new Float32Array(right.length);
  return {sampleRate:rate,duration:14,numberOfChannels:2,getChannelData:i=>[left,right][i]};
}
test("variable tempo, swing, quiet hits, stop and restart survive stereo and resampling", () => {
  const beats = [1.63,2.24,2.77,3.28,3.71,4.12,4.51,4.91,5.27,5.62,7.31,7.92,8.52,9.11,9.7,10.23,10.84,11.43,12.04,12.63,13.27];
  for (const rate of [22050,44100,48000,96000]) {
    for(const stereo of ["right","inverted"]){
      const track = chart(recording(rate,beats,stereo));
      if(stereo==="right") assert.equal(track.waveChannel,1);
      assert.equal(track.notes.length,beats.length);
      track.notes.forEach((note,i) => assert.ok(Math.abs(note-beats[i])<.015));
      for(const difficulty of ["easy","normal","hard"]){
        const notes = arrange(track,difficulty);
        for(const {at} of notes) assert.ok(beats.some(b=>Math.abs(b-at)<.015));
        assert.equal(new Set(notes.map(n=>n.at)).size,beats.length);
      }
    }
  }
});
test("all seven arrangements use recorded events and preserve the swung drum attacks",()=>{
  const songs = [...Object.values(singles), ...[0,6,12,17].map(hour =>
    edition(Date.UTC(2026,1,1,hour-5,-30)))];
  for(const song of songs) {
    const track = jaipur(song);
    const events = new Set([...track.notes,...track.subdivisions.filter(Boolean)]);
    for(const level of ["easy","normal","hard"]){
      const round = newRound(arrange(track,level));
      for(const {at,lane} of round.notes){
        assert.ok(events.has(at));
        assert.equal(round.tap(lane,at),"Perfect");
      }
      assert.equal(round.grade(),"SSS");
    }
    if (!song.steps) assert.ok(Math.abs(track.subdivisions[0] - track.notes[0] - .52*60/song.bpm)<1e-6);
    const imported = chart({sampleRate:track.rate,duration:track.duration,getChannelData:()=>track.pcm});
    const detected = [...imported.notes,...imported.subdivisions.filter(Boolean)];
    const attacks = track.notes.filter(at=>at>imported.offset+1.51 && at<imported.offset+imported.duration-.33);
    const found = attacks.filter(at => detected.some(t => Math.abs(t+imported.offset-at)<.025));
    assert.ok(found.length >= attacks.length*.95, song.name+" "+found.length+"/"+attacks.length);
  }
});
test("a steady tone with no attacks is declined instead of inventing notes",()=>{
  const data = Float32Array.from({length:480000},(_,i)=>.3*Math.sin(2*Math.PI*220*i/48000));
  assert.throws(()=>chart({duration:10,sampleRate:48000,getChannelData:()=>data}), /pulse/);
});
