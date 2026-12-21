import { recordChart } from "./records.js";
import { judge } from "./music.js";

// Four-bar phrases alternate hands. The imported track's onset spacing chooses
// the variations, and stronger subdivisions are preserved on the higher tiers.
export function arrange(track, difficulty) {
  if (track.record) return recordChart(track, difficulty);
  const lanes = [0, 2, 1, 3, 2, 0, 3, 1, 0, 1, 2, 3, 1, 3, 0, 2];
  const out = [],
    last = [-1, -1, -1, -1];
  const seed = track.notes.reduce((sum, t) => sum + Math.round(t * 100), 0) % 4;
  function add(at, lane) {
    if (at - last[lane] < 0.39 || at > track.duration - 0.22) return;
    out.push({ at, lane });
    last[lane] = at;
  }
  track.notes.forEach((t, i) => {
    const preferred = lanes[(i + seed) % 16];
    // A fast beat can fall in a lane used by the preceding chord.
    const lane = t - last[preferred] >= .39 ? preferred : last.indexOf(Math.min(...last));
    add(t, lane);
    if (difficulty === "easy") return;
    if (i % 8 === 4 || (difficulty === "hard" && i % 4 === 2))
      add(t, (lane + 2) % 4);
    const gap = (track.notes[i + 1] ?? track.duration) - t;
    if (gap < 0.41 || (difficulty === "normal" && i % 4 !== 1)) return;
    // Extra notes are always played by the recording, including swung offbeats.
    const middle = track.subdivisions?.[i];
    if (middle == null || middle - t < .18 || t + gap - middle < .18) return;
    const next = lanes[(i + 1 + seed) % 16];
    const fill = [(lane + 3) % 4, (lane + 1) % 4, (lane + 2) % 4].find(
      (l) => l !== next && middle - last[l] > 0.4,
    );
    if (fill !== undefined) add(middle, fill);
  });
  return out;
}

// Grade before rounding so a near-perfect run can never display SSS.
export function rating(accuracy) {
  if (accuracy === 100) return "SSS";
  if (accuracy >= 98) return "SS";
  if (accuracy >= 95) return "S";
  if (accuracy >= 90) return "A";
  if (accuracy >= 80) return "B";
  if (accuracy >= 70) return "C";
  return "D";
}

export function newRound(notes) {
  const stats = {
    life: 100,
    missStreak: 0,
    hit: 0,
    combo: 0,
    longest: 0,
    points: 0,
    perfect: 0,
    miss: 0,
    errors: 0,
    results: [],
  };
  const played = new Set();
  let cursor = 0;
  function expire(time) {
    let missed = false;
    while (stats.life > 0 && cursor < notes.length && notes[cursor].at < time - 0.19) {
      if (!played.has(cursor)) {
        stats.miss++;
        stats.combo = 0;
        // A full meter lasts exactly five consecutive misses, even on slow frames.
        stats.life = Math.max(0, stats.life - (12 + 4 * stats.missStreak));
        stats.missStreak++;
        missed = true;
      }
      cursor++;
    }
    return missed;
  }
  function tap(lane, time) {
    expire(time);
    if (!stats.life) return null;
    for (let i = cursor; i < notes.length && notes[i].at <= time + 0.19; i++) {
      if (played.has(i) || notes[i].lane !== lane) continue;
      const offset = time - notes[i].at,
        grade = judge(offset);
      if (!grade) continue;
      stats.results[i] = { grade, offset };
      played.add(i);
      stats.hit++;
      stats.missStreak = 0;
      stats.life = Math.min(100, stats.life + (grade === "Perfect" ? 8 : 4));
      stats.combo++;
      stats.longest = Math.max(stats.combo, stats.longest);
      if (grade === "Perfect") stats.perfect++;
      stats.points +=
        (grade === "Perfect" ? 300 : 150) + Math.min(50, stats.combo - 1) * 5;
      return grade;
    }
    stats.combo = 0;
    stats.errors++;
    stats.life = Math.max(0, stats.life - 4);
    return "Off beat";
  }
  function rawAccuracy() {
    const total = stats.hit + stats.miss + stats.errors;
    return total ? (50 * (stats.hit + stats.perfect)) / total : 0;
  }
  return {
    notes, stats, expire, tap,
    accuracy: () => Math.round(rawAccuracy()),
    percent: () => Math.floor(rawAccuracy() * 100) / 100 + "%",
    grade: () => stats.life === 0 ? "D" : rating(rawAccuracy()),
  };
}

// Four warm-arcade inks, matched to the physical-looking pads in vinyl.css.
const inks = [
  ["#ffe6a2", "#c68136", "#64421f", "#4c3826"],
  ["#ffad78", "#eb572f", "#782d1a", "#46261e"],
  ["#ffc0cf", "#c76388", "#64394c", "#412831"],
  ["#c6eadc", "#4e9f92", "#28584c", "#253d36"],
];
export function makeHighway(canvas) {
  const c = canvas.getContext("2d");
  const target = 792;
  const flashes = [-2, -2, -2, -2], hits = [];
  // Bake the ruled channels and engraved note faces once per round.
  // Only notes and brief feedback change on the audio-clock-driven frame.
  const layer = (width, height) => {
    const element = (canvas.ownerDocument || document).createElement("canvas");
    element.width = width;
    element.height = height;
    return [element, element.getContext("2d")];
  };
  const [back, bg] = layer(800, 960);
  bg.fillStyle = "#121410";
  bg.fillRect(0, 0, 800, 960);
  const notes = [], washes = [];
  inks.forEach(([lit, mid, edge, tint], lane) => {
    const x = lane * 200;
    const column = bg.createLinearGradient(x, 0, x + 200, 0);
    column.addColorStop(0, "#111310");
    column.addColorStop(.55, tint);
    column.addColorStop(1, "#181713");
    bg.fillStyle = column;
    bg.fillRect(x + 2, 0, 196, target + 25);
    bg.fillStyle = lit + "22";
    for (let j = 0; j < target; j += 24) bg.fillRect(x + 2, j, j % 96 ? 7 : 18, 2);
    bg.fillStyle = lit + "35";
    bg.fillRect(x + 10, target - 14, 180, 28);
    bg.fillStyle = lit;
    bg.fillRect(x, target - 2, 200, 4);
    for (const dx of [10, 186]) bg.fillRect(x + dx, target - 16, 4, 32);

    const wash = c.createLinearGradient(0, target - 250, 0, target);
    wash.addColorStop(0, lit + "00");
    wash.addColorStop(1, lit + "aa");
    washes.push(wash);

    const [tile, g] = layer(184, 49);
    const shape = () => {
      g.beginPath();
      g.moveTo(3, 10); g.lineTo(13, 1); g.lineTo(171, 1);
      g.lineTo(181, 10); g.lineTo(181, 34); g.lineTo(171, 44);
      g.lineTo(13, 44); g.lineTo(3, 34); g.closePath();
    };
    g.fillStyle = "#080807";
    g.fillRect(8, 31, 168, 16);
    const face = g.createLinearGradient(0, 1, 0, 44);
    face.addColorStop(0, lit);
    face.addColorStop(.46, mid);
    face.addColorStop(1, edge);
    shape(); g.fillStyle = face; g.fill();
    g.strokeStyle = lit;
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = edge + "ad";
    g.fillRect(21, 13, 142, 17);
    g.fillStyle = lit;
    g.fillRect(27, 17, 130, 2);
    g.fillRect(27, 24, 130, 2);
    g.fillRect(86, 14, 12, 15);
    notes.push(tile);
  });
  let current, first = 0, previousTime = -Infinity;
  function draw(round, t, speed, reduced) {
    if (current !== round || t < previousTime) first = 0;
    current = round;
    previousTime = t;
    c.drawImage(back, 0, 0);
    for (let lane = 0; lane < 4; lane++) {
      const age = t - flashes[lane];
      if (age < 0 || age >= .28) continue;
      const x = lane * 200;
      c.globalAlpha = Math.max(0, 1 - age / .24) * (reduced ? .23 : .65);
      c.fillStyle = washes[lane];
      c.fillRect(x + 2, target - 250, 196, 263);
      if (!reduced && hits[lane]) {
        c.globalAlpha = Math.max(0, 1 - age / .28);
        c.fillStyle = inks[lane][0];
        for (let j = 0; j < 6; j++) {
          c.fillRect(x + 28 + j * 24, target - 9 - age * (380 + (j * 137) % 390), 4, 8);
        }
      }
    }
    c.globalAlpha = 1;
    while (first < round.notes.length && round.notes[first].at < t - .19) first++;
    for (let i = first; i < round.notes.length; i++) {
      const { lane, at } = round.notes[i], gap = at - t;
      if (gap > speed + .1) break;
      if (round.stats.results[i]) continue;
      const y = Math.round(target - Math.max(-.035, gap) * target / speed);
      if (gap < 0) c.globalAlpha = Math.max(0, 1 + gap / .19);
      c.drawImage(notes[lane], lane * 200 + 8, y - 19);
      c.globalAlpha = 1;
    }
  }
  return {
    draw,
    light(lane, t, grade) {
      flashes[lane] = t;
      hits[lane] = grade !== "Off beat";
    },
  };
}
