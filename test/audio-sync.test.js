import test from "node:test";
import assert from "node:assert/strict";
import { audioSync, audibleTime, tapSeries } from "../src/audio-sync.js";
import { newRound } from "../src/lanes.js";

const near = (actual, expected) => assert.ok(Math.abs(actual-expected) < 1e-6, actual+" vs "+expected);
test("Bluetooth output timestamps and fallback latency are never counted twice", () => {
  const audio = {currentTime: 10, baseLatency: .012, outputLatency: .18,
    getOutputTimestamp: () => ({contextTime:9.74,performanceTime:980})};
  near(audibleTime(audio, 990, 1000), 9.75);
  for (const stamp of [{contextTime:0,performanceTime:0},
    {contextTime:4,performanceTime:200}, {contextTime:NaN,performanceTime:990}]) {
    audio.getOutputTimestamp = () => stamp;
    near(audibleTime(audio, 990, 1000), 9.798);
  }
  audio.getOutputTimestamp = () => { throw Error("unsupported"); };
  audio.outputLatency = .3;
  near(audibleTime(audio, undefined, 1000), 9.688);
});

test("tap calibration tolerates skipped beats, double taps and a stray hit", () => {
  for (const ms of [-120,0,70,180,310,455]) {
    const collect = tapSeries(2);
    let result;
    [0,5,-5,10,0,0,-5,75].forEach((jitter,i) => {
      const time = 2 + (i + (i < 3 ? 1 : 3)) * .85 + (ms+jitter)/1000;
      result = collect(time);
      assert.equal(result.count, i+1);
      assert.equal(collect(time+.01), undefined);
    });
    assert.equal(result.ms, ms);
  }
  const shaky = tapSeries(1);
  let result;
  for (let i=0; i<8; i++) result = shaky(1+i*.85+(i%2 ? .05 : .28));
  assert.equal(result.ms,null);
});

test("a simulated headphone path calibrates, scores in sync and resets on output change", async t => {
  const nodes = {};
  const find = key => nodes[key] ??= {
    dataset:{}, style:{}, setAttribute(){}, focus(){},
    showModal(){ this.open=true; }, close(){ this.open=false; },
  };
  let start, stops=0, clicks;
  const audio = {currentTime:1,outputLatency:.115,baseLatency:.005,sampleRate:44100,
    createBuffer: (_,size) => ({getChannelData: () => clicks = new Float32Array(size)}),
    createBufferSource: () => ({connect(){},disconnect(){},stop(){stops++;},start(time){start=time;}}),
  };
  const sync = audioSync(find,async()=>audio,()=>audio);
  t.after(sync.close);
  const tap=find("#sync-tap"), dialog=find("#sync-panel");
  find("#audio-sync").onclick();
  await tap.onclick({detail:1});
  assert.ok(clicks.some(v=>v>.1));
  // 120 ms already reported plus 175 ms of unreported delay.
  for(let i=1;i<=8;i++) {
    audio.currentTime=start+i*.85+.295;
    if(i%2) dialog.onkeydown({code:"Space",preventDefault(){},stopPropagation(){}});
    else {
      tap.onpointerdown({button:0});
      tap.onclick({detail:1});
    }
  }
  assert.equal(stops,1);
  assert.equal(find("#sync-offset").value,"175");
  assert.equal(sync.offset,0);
  find("#sync-apply").onclick();
  assert.equal(dialog.open,false);
  assert.equal(sync.offset,.175);
  const notes=[2,10,32,59,66].map(at=>({at,lane:0}));
  const round=newRound(notes);
  for(const {at} of notes) {
    audio.currentTime=10+at+.295;
    const clock = audibleTime(audio,undefined,1000)-10-sync.offset;
    near(clock,at);
    round.expire(clock);
    assert.equal(round.tap(0,clock),"Perfect");
  }
  assert.equal(round.grade(),"SSS");
  audio.outputLatency=.12;
  assert.equal(sync.changed(audio),false);
  audio.outputLatency=.01;
  assert.equal(sync.changed(audio),true);
  assert.equal(sync.offset,0);
});

test("manual correction works without audio access and cancelling leaves prior timing intact", async () => {
  const nodes={};
  const find=key=>nodes[key]??={style:{},dataset:{},focus(){},setAttribute(){},
    showModal(){this.open=true;},close(){this.open=false;}};
  const sync=audioSync(find,async()=>{throw Error();},()=>null);
  find("#audio-sync").onclick();
  await find("#sync-tap").onclick({detail:1});
  assert.match(find("#sync-status").textContent,/unavailable/);
  find("#sync-offset").value="-65";
  find("#sync-offset").oninput();
  find("#sync-apply").onclick();
  assert.equal(sync.offset,-.065);
  find("#audio-sync").onclick();
  find("#sync-reset").onclick();
  find("#sync-close").onclick();
  assert.equal(sync.offset,-.065);
  find("#audio-sync").onclick();
  find("#sync-reset").onclick();
  find("#sync-apply").onclick();
  assert.equal(sync.offset,0);
});
