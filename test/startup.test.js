import test from "node:test";
import assert from "node:assert/strict";
import { settleFrames, stageScale } from "../src/startup.js";

function samples(times, earliest = 0, aborted = false) {
  let queued;
  const ready = settleFrames(cb => { queued = cb; }, earliest, { aborted });
  for (const time of times) {
    const draw = queued;
    queued = null;
    assert.ok(draw, "released before the last sample");
    draw(time);
  }
  assert.equal(queued, null, "still waiting");
  return ready;
}

test("a stalled frame restarts the readiness count", async () => {
  await samples([0,16,32,48,141,157,173,189,205]);
  await samples([0,16,32,48,64,80,96], 88);
});

test("slow screens and skipped openings can always exit", async () => {
  await samples([0,100,200,300,400,500,600]);
  await samples([0], 650, true);
});

test("render scale respects device density and caps high-resolution buffers", () => {
  assert.equal(stageScale(1280,720,1),1);
  assert.equal(stageScale(390,844,3),1.5);
  for(const [w,h] of [[430,932],[768,1024],[1920,1080],[2560,1440]]) {
    const scale = stageScale(w,h,2);
    assert.ok(scale >= .75 && scale <= 1.5);
    assert.ok(w*h*scale*scale <= (w<=760 ? 750000 : 2304000) + 1);
  }
});
