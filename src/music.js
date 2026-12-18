// The four arrangements follow the clock in Jaipur. No samples or network calls.
export function edition(now = Date.now()) {
  const h = new Date(now + 330 * 60000).getUTCHours();
  if (h < 6 || h >= 22)
    return {
      name: "Midnight",
      bpm: 88,
      key: -2,
      sky: "#343062",
      sun: "#c4baf6",
      night: true,
    };
  if (h < 12)
    return {
      name: "First light",
      bpm: 106,
      key: 2,
      sky: "#616692",
      sun: "#ffcb95",
    };
  if (h < 17)
    return {
      name: "Afternoon",
      bpm: 112,
      key: 4,
      sky: "#26566a",
      sun: "#fcd48c",
    };
  return { name: "Sundown", bpm: 98, key: 0, sky: "#6b385d", sun: "#ff8a61" };
}
const tau = Math.PI * 2;
export const singles = {
  roof: {title:"Tin Roof", name:"Guitar pop", bpm:124, key:-2, ink:"#edab22",
    roots:[48,55,53,50], steps:[0,2,3,4,6], shape:[0,7,12,16,19]},
  metro: {title:"Last Metro", name:"Broken beat", bpm:86, key:0, ink:"#6287c9",
    roots:[45,41,50,40], steps:[0,2,3,5,6], shape:[0,7,10,15,19]},
  sunday: {title:"Sunday", name:"Slow keys", bpm:96, key:1, ink:"#7ea381",
    roots:[41,48,45,43], steps:[0,2,4,7], shape:[0,7,11,16,21]},
};

// Short mechanical switch transient. The low body and brief noise tail share
// a single buffer per key so key presses don't allocate new sample data.
export function keyClick(lane,rate=24000) {
  const pcm=new Float32Array(Math.floor(rate*.072));
  let seed=312+lane;
  for(let i=0;i<pcm.length;i++) {
    const t=i/rate;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/2147483648-1;
    pcm[i]=.11*Math.sin(tau*(162+lane*28)*t)*Math.exp(-75*t)
      + .13*noise*Math.exp(-380*t)
      + (t>.009 ? .06*noise*Math.exp(-260*(t-.009)):0);
  }
  return pcm;
}
export function jaipur(song) {
  const rate = 24000,
    beat = 60 / song.bpm;
  const pcm = new Float32Array(Math.ceil(beat * 48 * rate));
  const notes = [], accents = [];
  let seed = 7543;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
  function write(at, length, voice) {
    const start = Math.round(at * rate);
    const n = Math.min(pcm.length - start, Math.round(length * rate));
    for (let i = 0; i < n; i++)
      pcm[start + i] += voice(i / rate, i) * Math.min(1, (n - i) / 300);
  }
  // Damped, fractional delay line for the picked guitar strings.
  function pluck(at, midi, gain, decay = 1.55) {
    const period = rate / (440 * 2 ** ((midi + song.key - 69) / 12));
    const n = Math.floor(period),
      fraction = period - n,
      ring = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) ring[i] = random();
    let last = 0;
    write(at, decay, (t, i) => {
      const a = i % (n + 1),
        b = (i + 1) % (n + 1);
      const value = ring[b] * (1 - fraction) + ring[a] * fraction;
      last = ring[a] = 0.68 * value + 0.31 * last;
      return last * gain * Math.exp(-2.6 * t) * Math.min(1, t * 250);
    });
  }
  const chords = song.roots ? song.roots.map((root,i) =>
    song.shape.map((n,k) => root+n-(song.title==="Tin Roof" && i===3 && k===3 ? 1 : 0))) : [
    [50, 57, 61, 66, 69],
    [47, 54, 57, 62, 66],
    [43, 50, 54, 59, 62],
    [45, 52, 59, 61, 64],
  ];
  const lead = [78, 76, 73, 69, 71, 73, 76, 73, 71, 69, 66, 69, 71, 73, 76, 81];
  for (let bar = 0; bar < 12; bar++) {
    const chord = chords[bar % 4],
      base = bar * 4 * beat;
    if (song.steps) {
      const keys = song === singles.sunday, broken = song === singles.metro;
      const tone = (when,midi,amp,length) => {
        const w=tau*440*2**((midi+song.key-69)/12);
        write(when,length,t=>amp*Math.sin(w*t+.9*Math.sin(2*w*t)*Math.exp(-9*t))*
          Math.exp(-4.2*t/length)*Math.min(t*190,1));
      };
      for(let j=0;j<8;j++) {
        const t=base+(j/2+(j%2 ? (broken?.085:keys?.047:0):0))*beat;
        const accent=song.steps.includes(j);
        if (bar) (accent ? notes : accents).push(t);
        if(j===0 || j===(broken?5:4)) {
          write(t,.36,s=>.56*Math.sin(tau*(49*s+1.38*(1-Math.exp(-57*s))))*Math.exp(-12*s));
          tone(t,chord[0]-12,.39,beat*2.6);
        }
        if(j===2 || j===6)
          write(t,.2,s=>(.24*random()+.17*Math.sin(tau*166*s))*Math.exp(-24*s));
        write(t,.1,s=>(accent?.145:.048)*random()*Math.exp(-65*s));
        if(!accent) continue;
        if(!keys && !broken) {
          chord.slice(j===0?0:2).forEach((m,i)=>pluck(t+.009*i,m,.19,.86));
          if(bar>1) pluck(t,chord[[4,2,3,1][(j+bar)%4]]+12,.22);
        } else {
          if(j===0 || j===(keys?4:3))
            chord.slice(1).forEach((m,i)=>tone(t+i*.016,m,.135,keys?1.95:.58));
          const degree=broken?[3,1,4,2,4,1,3,1]:[3,1,2,3,4,1,2,2];
          tone(t,chord[degree[(j+(bar%2)*3)%8]]+12,.16,keys?1.36:.49);
          if(broken && j===6) pluck(t,chord[1],.18,.42);
        }
      }
      continue;
    }
    for (let j = 0; j < 4; j++) {
      const t = base + j * beat;
      if (bar > 0) {
        notes.push(t);
        // Follow the picked offbeat when present, otherwise the swung hat.
        accents.push(t + beat * (j === 1 || j === 2 ? 0.5 : 0.52));
      }
      if (j % 2 === 0) {
        write(
          t,
          0.32,
          (t) =>
            0.45 *
            Math.sin(tau * (47 * t + 1.53 * (1 - Math.exp(-49 * t)))) *
            Math.exp(-13 * t),
        );
        const hz = 440 * 2 ** ((chord[0] + song.key - 12 - 69) / 12);
        write(
          t,
          1.85 * beat,
          (t) =>
            0.23 *
            (Math.sin(tau * hz * t) + 0.25 * Math.sin(2 * tau * hz * t)) *
            Math.exp(-1.7 * t) *
            Math.min(1, t * 90),
        );
      } else {
        write(
          t,
          0.27,
          (t) =>
            (0.19 * random() + 0.1 * Math.sin(tau * 178 * t)) *
            Math.exp(-21 * t),
        );
      }
      write(t + beat * 0.52, 0.12, (t) => 0.086 * random() * Math.exp(-53 * t));
      if (j === 0 || j === 3)
        chord.forEach((note, k) =>
          pluck(t + k * 0.016, note, j === 0 ? 0.215 : 0.12),
        );
      if (j === 1 || j === 2) pluck(t + 0.5 * beat, chord[4 - j], 0.21);
      if (bar >= 2 && (j !== 3 || bar % 2 === 1)) {
        const m = lead[(bar * 4 + j) % 16];
        pluck(t, m, 0.28);
        const w = tau * 440 * 2 ** ((m + song.key - 69) / 12);
        write(
          t,
          beat * 1.5,
          (t) =>
            0.089 *
            Math.sin(w * t + 0.13 * Math.sin(t * 27)) *
            Math.exp(-3 * t) *
            Math.min(1, 35 * t),
        );
      }
    }
  }
  const delay = Math.round(0.75 * beat * rate);
  for (let i = 0; i < pcm.length; i++) {
    pcm[i] =
      Math.tanh((pcm[i] + (i >= delay ? 0.23 * pcm[i - delay] : 0)) * 1.28) *
      Math.min(1, (pcm.length - i) / (rate * 0.45));
  }
  const subdivisions = notes.map((t, i) => accents.find(at =>
    at > t && at < (notes[i + 1] ?? Infinity)) ?? null);
  return { rate, pcm, notes, subdivisions, duration: pcm.length / rate };
}

// Measure channels separately so a panned beat or an inverted stereo pair
// survives. Filter coefficients are derived from the actual decode rate.
export function chart(audio) {
  if (audio.duration < 6) throw Error("Choose at least six seconds of music.");
  const rate = audio.sampleRate;
  const hop = Math.round(rate * .005);
  const seconds = hop / rate;
  const channels = Array.from({length: audio.numberOfChannels || 1},
    (_, i) => audio.getChannelData(i));
  const frames = Math.floor(channels[0].length / hop);
  const span = Math.min(frames, Math.floor(30 / seconds));
  const lowPass = 1 - Math.exp(-tau * 160 / rate);
  const highPass = 1 - Math.exp(-tau * 2400 / rate);
  const bands = Array.from({length: 3}, () => new Float32Array(frames));
  let waveChannel = 0, loudest = 0;
  channels.forEach((samples, channel) => {
    let low = 0, body = 0, power = 0;
    for (let i = 0; i < frames; i++) {
      let bass = 0, mid = 0, treble = 0;
      for (let j = i * hop; j < (i + 1) * hop; j++) {
        const sample = samples[j];
        low += lowPass * (sample - low);
        body += highPass * (sample - body);
        bass += low * low;
        mid += (body - low) ** 2;
        treble += (sample - body) ** 2;
      }
      bands[0][i] += bass / hop;
      bands[1][i] += mid / hop;
      bands[2][i] += treble / hop;
      power += bass + mid + treble;
    }
    if (power > loudest) { waveChannel = channel; loudest = power; }
  });
  // Compare a 20 ms envelope with the preceding window. Combine relative
  // rises with absolute energy to pick out hats over bass and softer verses.
  const flux = new Float32Array(frames);
  const energy = new Float32Array(frames);
  for (const band of bands) {
    let sum = 0;
    const previous = new Float32Array(4);
    for (let i = 0; i < frames; i++) {
      sum += band[i] - (band[i - 4] || 0);
      const rms = Math.sqrt(Math.max(0, sum) / 4);
      energy[i] += rms;
      flux[i] += Math.max(0, rms - previous[i % 4]) / Math.sqrt(.003 + rms);
      previous[i % 4] = rms;
    }
  }
  // Prefer a rhythmically active passage over an equally loud sustained sound.
  let total = 0, peak = 0, start = 0;
  for (let i = 0; i < frames; i++) {
    total += flux[i] + energy[i] * .05;
    if (i >= span) total -= flux[i - span] + energy[i - span] * .05;
    if (i >= span - 1 && total > peak) {
      peak = total;
      start = i + 1 - span;
    }
  }
  if (loudest / channels[0].length < 1e-8)
    throw Error("This recording is too quiet. Try a different song.");

  const attacks = [];
  for (let i = start + Math.floor(1.5 / seconds); i < start + span - Math.ceil(.32 / seconds); i++) {
    if (flux[i] <= flux[i - 1] || flux[i] < flux[i + 1]) continue;
    let mean = 0, square = 0;
    for (let j = i - 60; j <= i + 60; j++) {
      mean += flux[j];
      square += flux[j] ** 2;
    }
    mean /= 121;
    const deviation = Math.sqrt(Math.max(0, square / 121 - mean ** 2));
    if (flux[i] < Math.max(.004, mean * 1.55 + deviation * .9, Math.sqrt(energy[i]) * .095)) continue;
    // Backtrack from the peak to the attack edge, compensating for the
    // envelope window without snapping swing or tempo changes to a BPM grid.
    let edge = i;
    while (edge > i - 5 && flux[edge - 1] > flux[i] * .25) edge--;
    const t = (edge - start) * seconds;
    if (t >= 1.49) attacks.push({ t, strength: flux[i] - mean });
  }
  attacks.sort((a, b) => b.strength - a.strength);
  const notes = [];
  for (const {t} of attacks)
    if (notes.every(other => Math.abs(t - other) >= .32)) notes.push(t);
  if (notes.length < 4)
    throw Error("I can’t find a steady pulse here. Try a song with drums.");
  notes.sort((a, b) => a - b);
  const subdivisions = notes.map((t, i) => {
    const end = notes[i + 1] ?? span * seconds;
    return attacks.find(a => a.t - t >= .19 && end - a.t >= .19)?.t ?? null;
  });
  return {offset: start * seconds, duration: Math.min(30, span * seconds),
    notes, subdivisions, waveChannel};
}

export function judge(delta) {
  const error = Math.abs(delta);
  return error <= 0.085 ? "Perfect" : error <= 0.19 ? "Good" : "";
}
