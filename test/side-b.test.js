import test from "node:test";
import { arrange, newRound, rating } from "../src/lanes.js";

const sequence = (count) => Array.from({length:count}, (_,i) => ({at:i+1,lane:i%4}));

test("a fifth consecutive miss freezes the round, including between frames", () => {
  const round = newRound(sequence(12));
  for (const [i, hp] of [88,72,52,28,0].entries()) {
    round.expire(i + 1.2);
    assert.equal(round.stats.life,hp);
  }
  assert.equal(round.tap(1,6),null);
  assert.equal(round.expire(13),false);
  assert.equal(round.stats.miss,5);
  assert.equal(round.grade(),"D");
  const delayed = newRound(sequence(12));
  assert.equal(delayed.tap(2,7),null);
  assert.deepEqual(delayed.stats,round.stats);
});
test("hits reset escalating damage and recover life up to 100", () => {
  const round = newRound(sequence(10));
  round.expire(2.3);
  assert.equal(round.tap(2,3.12),"Good");
  assert.equal(round.stats.life,76);
  round.expire(4.3);
  assert.equal(round.stats.life,64);
  round.tap(3,4.5);
  assert.equal(round.stats.life,60);
  round.tap(0,5);
  assert.equal(round.stats.life,68);
  for (let i=5;i<10;i++) round.tap(i%4,i+1);
  assert.equal(round.stats.life,100);
  assert.equal(round.stats.missStreak,0);
});
test("grades respect exact boundaries, imperfect runs and failed finishes", () => {
  for (const [threshold,grade,below] of [
    [100,"SSS","SS"], [98,"SS","S"], [95,"S","A"], [90,"A","B"],
    [80,"B","C"], [70,"C","D"]
  ]) {
    assert.equal(rating(threshold),grade);
    assert.equal(rating(threshold-.001),below);
  }
  const round = newRound(sequence(120));
  for (let i=0;i<114;i++) round.tap(i%4,i+1);
  assert.equal(round.grade(),"SSS");
  round.tap(2,115.12);
  assert.equal(round.accuracy(),100);
  assert.equal(round.percent(),"99.56%");
  assert.equal(round.grade(),"SS");
  round.expire(121);
  assert.equal(round.stats.life,0);
  assert.equal(round.grade(),"D");
});

test("four-lane patterns increase in density without impossible repeats", () => {
  const song = jaipur(edition());
  let size = 0;
  for (const level of ["easy", "normal", "hard"]) {
    const notes = arrange(song, level),
      round = newRound(notes);
    assert.ok(notes.length > size);
    size = notes.length;
    assert.equal(new Set(notes.map((n) => n.lane)).size, 4);
    const last = [-1, -1, -1, -1];
    for (const { at, lane } of notes) {
      assert.ok(at - last[lane] >= 0.39);
      last[lane] = at;
      assert.equal(round.tap(lane, at), "Perfect");
    }
    assert.equal(round.stats.longest, size);
    assert.equal(round.accuracy(), 100);
  }
});
test("chords accept either order, misses and extra inputs break combos", () => {
  const round = newRound([
    { at: 1, lane: 1 },
    { at: 1, lane: 3 },
    { at: 2, lane: 0 },
  ]);
  assert.equal(round.tap(3, 1), "Perfect");
  assert.equal(round.tap(1, 1.11), "Good");
  assert.equal(round.stats.combo, 2);
  assert.equal(round.tap(1, 1.12), "Off beat");
  assert.equal(round.stats.combo, 0);
  round.expire(2.4);
  assert.equal(round.stats.miss, 1);
  assert.equal(round.stats.hit, 2);
  assert.equal(round.stats.longest, 2);
  assert.equal(round.accuracy(), 38);
});
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chart, edition, jaipur, judge, keyClick, singles } from "../src/music.js";

test("each single has a distinct rhythm and three playable levels", () => {
  const rhythms = new Set();
  for (const song of Object.values(singles)) {
    const track = jaipur(song);
    rhythms.add(track.notes.join(","));
    assert.ok(track.pcm.every(value => Math.abs(value) <= 1));
    assert.ok(track.pcm.some(value => Math.abs(value) > .25));
    let size = 0;
    for (const level of ["easy", "normal", "hard"]) {
      const notes = arrange(track, level);
      assert.ok(notes.length > size);
      size = notes.length;
      const round = newRound(notes);
      let previous = 0;
      for (const {at,lane} of notes) {
        assert.ok(at >= previous && at < track.duration - .19);
        assert.equal(round.tap(lane,at),"Perfect");
        previous = at;
      }
      assert.equal(round.accuracy(),100);
    }
  }
  assert.equal(rhythms.size,3);
});
test("the four key sounds decay quickly and stay below the track", () => {
  for (let lane=0;lane<4;lane++) {
    const pulse = keyClick(lane);
    assert.ok(pulse.some(value => Math.abs(value) > .05));
    assert.ok(pulse.every(value => Math.abs(value) < .25));
    assert.ok(pulse.slice(-80).every(value => Math.abs(value) < .002));
  }
});

test("Jaipur clock changes the track and every beat fits the recording", () => {
  const songs = [0, 6, 12, 17, 22].map((hour) =>
    edition(Date.UTC(2026, 1, 1, hour - 5, -30)),
  );
  assert.deepEqual(
    songs.map((s) => s.name),
    ["Midnight", "First light", "Afternoon", "Sundown", "Midnight"],
  );
  for (const song of songs.slice(0, 4)) {
    const { pcm, duration, notes } = jaipur(song);
    assert.equal(notes.length, 44);
    assert.ok(notes[0] > 1.48 && notes.at(-1) < duration - 0.2);
    assert.ok(pcm.every((v) => Math.abs(v) <= 1));
    assert.ok(pcm.some((v) => Math.abs(v) > 0.25));
  }
});

function audio(seconds, pulses = false) {
  const rate = 24000;
  const raw = new Float32Array(rate * seconds);
  if (pulses)
    for (let i = 8 * rate; i < raw.length; i += rate / 2)
      raw.fill(0.75, i, i + 300);
  return { duration: seconds, sampleRate: rate, getChannelData: () => raw };
}
test("local music picks the active half-minute and recovers real transients", () => {
  const { notes, offset, duration } = chart(audio(38, true));
  assert.ok(offset > 7.4);
  assert.equal(duration, 30);
  assert.ok(notes.length > 50);
  for (const [i, note] of notes.entries()) {
    assert.ok(
      Math.abs(Math.round((note + offset) * 2) / 2 - note - offset) < 0.02,
    );
    if (i) assert.ok(note - notes[i - 1] > 0.43);
  }
});
test("short or silent files give a useful error", () => {
  assert.throws(() => chart(audio(3)), /six seconds/);
  assert.throws(() => chart(audio(10)), /quiet/);
});
test("tap feedback distinguishes timing either side of a beat", () => {
  for (const sign of [-1, 1]) {
    assert.equal(judge(sign * 0.03), "Perfect");
    assert.equal(judge(sign * 0.15), "Good");
    assert.equal(judge(sign * 0.25), "");
  }
});
test("direct-open page points to its assets and six unique projects", () => {
  const html = readFileSync("index.html", "utf8");
  const sources = [
    ...html.matchAll(/href="https:\/\/github.com\/SohamFr\/([^"]+)"/g),
  ];
  assert.equal(new Set(sources.map((m) => m[1])).size, 6);
  for (const [, file] of html.matchAll(/(?:href|src)="(\.\/[^"]+)"/g))
    assert.ok(readFileSync(file).length);
  assert.ok(html.includes('data-name="Side B"'));
  assert.ok(!html.includes("Commit FM"));
});
