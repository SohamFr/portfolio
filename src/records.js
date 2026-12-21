// The local set is optional. Without the recordings the public synth edition
// still builds, including its original charts, without remote audio requests.
export const records = typeof __SIDE_B_RECORDS__ === "undefined" ? null : __SIDE_B_RECORDS__;

// Two-bar phrases, indexed by recorded eighth-note position. Skipping a quiet
// slot never shifts the next downbeat. Letters are simultaneous two-hand hits.
const parts = {
  original: [
    ["0...2...1...3...", "0...1.2.3...1..."],
    ["0.2.1.3.0.213.2.", "1.3.0.2.1.320.3."],
    ["A2130213B1203120", "3201B23012.3A123"],
  ],
  roof: [
    ["0...1...2...3...", "3...2.1.0...2..."],
    ["0.1.2.3.210.2.1.", "3.2.1.0.123.1.2."],
    ["0123B2103210A123", "3210A1230123B210"],
  ],
  metro: [
    ["0...3...1...2...", "1...2...0...3..."],
    ["0.2.1.3.0.213...", "1.3.2.0.3.120.2."],
    ["A21302.1B12031.2", "B120312.A213021."],
  ],
  sunday: [
    ["0...2.1.3...1.2.", "2...0.3.1...3.0."],
    ["0.231.3.1.320.2.", "2.103.1.3.012.0."],
    ["A.213021B.120312", "B130.213A203.120"],
  ],
};
export function recordChart(track, difficulty) {
  const tier = {easy:0,normal:1,hard:2}[difficulty];
  const phrases = parts[track.record][tier];
  const last = [-1,-1,-1,-1], notes = [];
  for (const [ms, index, strength] of track.events) {
    const at = ms / 1000;
    const phrase = phrases[Math.floor(Math.abs(index) / 16) % 2];
    const slot = ((index % 16) + 16) % 16;
    let symbol = phrase[slot];
    // Let the real instrumental pickups lead in, and give accented breaks
    // priority where the backing pattern drops away.
    if (symbol === "." && strength >= 44 && at - (notes.at(-1)?.at ?? 0) > [.68,.39,.25][tier])
      symbol = String([0,2,1,3][slot % 4]);
    if (symbol === ".") continue;
    const pair = symbol === "A" ? [0,3] : symbol === "B" ? [1,2] : null;
    const lanes = pair && strength >= 32 ? pair : [pair?.[0] ?? Number(symbol)];
    for (const preferred of lanes) {
      const lane = at - last[preferred] >= .39 ? preferred : last.indexOf(Math.min(...last));
      if (at - last[lane] < .39) continue;
      notes.push({ at, lane });
      last[lane] = at;
    }
  }
  return notes;
}

// Direct-open pages can't fetch file: URLs. Their lazy script contains only
// the matching lossless excerpt, generated locally during the build.
async function readClip({record:id,sha256}, signal) {
  const path = "./offline/records/" + id;
  if (location.protocol !== "file:") {
    const response = await fetch(path + ".flac?v=" + sha256.slice(0,12), {signal, credentials:"omit", mode:"same-origin"});
    if (!response.ok) throw Error("Audio unavailable");
    return response.arrayBuffer();
  }
  return new Promise((resolve,reject) => {
    const script = document.createElement("script");
    const cleanup = () => { script.remove(); signal.removeEventListener("abort", fail); };
    const fail = () => { cleanup(); reject(Error("Audio unavailable")); };
    script.onload = () => {
      try {
        const binary = atob(script.dataset.clip);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
        resolve(bytes.buffer);
      } catch (error) { reject(error); }
      finally { cleanup(); }
    };
    script.onerror = fail;
    signal.addEventListener("abort", fail, {once:true});
    script.src = path + ".js";
    document.head.append(script);
  });
}

export async function loadRecord(context, track, signal) {
  const bytes = await readClip(track, signal);
  if (signal.aborted) throw Error("Cancelled");
  const buffer = await context.decodeAudioData(bytes);
  if (Math.abs(buffer.duration - track.duration) > .002)
    throw Error("Unexpected clip duration");
  return buffer;
}
