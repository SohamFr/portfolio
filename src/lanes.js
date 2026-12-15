import { judge } from "./music.js";

// Four-bar phrases alternate hands. The imported track's onset spacing chooses
// the variations, and stronger subdivisions are preserved on the higher tiers.
export function arrange(track, difficulty) {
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
    const lane = lanes[(i + seed) % 16];
    add(t, lane);
    if (difficulty === "easy") return;
    if (i % 8 === 4 || (difficulty === "hard" && i % 4 === 2))
      add(t, (lane + 2) % 4);
    const gap = (track.notes[i + 1] ?? track.duration) - t;
    if (gap < 0.41 || (difficulty === "normal" && i % 4 !== 1)) return;
    // Prefer an actual quieter attack to a metrical half-beat.
    const middle = track.subdivisions?.[i] ?? t + gap / 2;
    if (gap > 0.98 && !track.subdivisions?.[i]) return;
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

const colors = ["#f6f2df", "#ff6a33", "#ff6a33", "#f6f2df"];
export function makeHighway(canvas) {
  const c = canvas.getContext("2d");
  const target=792, flashes=[-2,-2,-2,-2], hits=[];
  const channel = c.createLinearGradient(0,0,200,0);
  for (const [at,ink] of [[0,"#090a08"],[.08,"#191b18"],[.5,"#222420"],[.95,"#191a16"],[1,"#10110e"]])
    channel.addColorStop(at,ink);
  const wash = c.createLinearGradient(0,target-270,0,target);
  wash.addColorStop(0,"#fff4d000");
  wash.addColorStop(1,"#ffdfafbb");
  function draw(round,t,speed,reduced){
    c.fillStyle="#11120f";
    c.fillRect(0,0,800,960);
    for(let l=0;l<4;l++){
      const x=l*200;
      c.save();
      c.translate(x,0);
      c.fillStyle=channel;
      c.fillRect(2,0,196,target+25);
      c.fillStyle="#ffffff20";
      for(let j=0;j<target;j+=24) c.fillRect(0,j,j%96?7:16,2);
      const age=t-flashes[l];
      const impact=Math.max(0,1-age/.24);
      if (impact>0) {
        c.globalAlpha=impact*(reduced?.23:.62);
        c.fillStyle=wash;
        c.fillRect(2,target-270,196,286);
        c.globalAlpha=1;
      }
      c.fillStyle=colors[l];
      c.globalAlpha=.22;
      c.fillRect(10,target-18,180,36);
      c.globalAlpha=1;
      c.fillRect(0,target-2,200,4);
      for(const dx of [10,186]) c.fillRect(dx,target-17,4,34);
      if(!reduced && hits[l] && age<.28) {
        c.globalAlpha=Math.max(0,1-age/.28);
        for(let j=0;j<11;j++){
          const travel=age*(400+(j*167)%500);
          c.fillRect(100+Math.cos(j*3.79)*(38+age*260),target-travel+age*age*1600,4,5+j%6);
        }
      }
      c.restore();
    }
    for (let i=0;i<round.notes.length;i++){
      const {lane,at}=round.notes[i], gap=at-t;
      if(gap>speed+.1)break;
      if(gap<-.19 || round.stats.results[i])continue;
      const y=Math.round(target-Math.max(-.035,gap)*target/speed);
      const x=lane*200+10;
      if(gap<0)c.globalAlpha=Math.max(0,1+gap/.19);
      c.fillStyle="#080907";
      c.fillRect(x,y-15,180,44);
      c.fillStyle=(lane===0||lane===3)?"#8a877c":"#a9370f";
      c.fillRect(x,y-16,180,38);
      c.fillStyle=colors[lane];
      c.fillRect(x,y-18,180,33);
      c.fillStyle="#ffffffaa";
      c.fillRect(x,y-18,180,4);
      c.fillStyle="#25261f77";
      for(let k=-1;k<=1;k++)c.fillRect(x+88+k*9,y-7,4,11);
      c.globalAlpha=1;
    }
  }
  return {draw,light(lane,t,grade){flashes[lane]=t;hits[lane]=grade!=="Off beat"}};
}

