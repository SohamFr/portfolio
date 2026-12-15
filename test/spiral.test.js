import assert from "node:assert/strict";
import test from "node:test";
import { spiralTrack } from "../src/spiral.js";

test("the landing is unique and the card playhead is continuous through every lap", () => {
  for (const height of [414,720,844,1150]) {
    const track = spiralTrack(height,6);
    assert.equal(track.at(0),-1);
    assert.equal(track.at(track.intro),0);
    for (let n=-10; n<6000; n++) {
      const p = n/10;
      assert.ok(Math.abs(track.at(track.pixels(p))-p) < 1e-9);
      if (p < 0) continue;
      assert.equal(track.id(p),Math.round(p)%6);
      const compact = track.compact(p);
      assert.ok(compact>=0 && compact<12);
      assert.ok(Math.abs((p-compact)/6 - Math.round((p-compact)/6)) < 1e-9);
    }
  }
});
test("subpixel offsets at an About stop never replay a lap on the way home", () => {
  const t = spiralTrack(844,6);
  for (const lap of [0,1,2,11]) {
    for (const offset of [-.5,-.2,0,.2,.5]) {
      const position = t.at(t.pixels(lap*6)+offset);
      assert.equal(position,lap*6);
      assert.equal(position % 6,0);
    }
  }
  assert.ok(t.at(t.pixels(6)-1)<6);
});
test("meter links choose the closest occurrence without crossing back into the landing", () => {
  const t=spiralTrack(782,6);
  assert.equal(t.nearest(0,5),5);
  assert.equal(t.nearest(5,0),6);
  assert.equal(t.nearest(6,5),5);
  assert.equal(t.nearest(31.1,2),32);
  assert.equal(t.id(t.at(t.pixels(5.51))),0);
  assert.equal(t.id(t.at(t.pixels(5.49))),5);
});
