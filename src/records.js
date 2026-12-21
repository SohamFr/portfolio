// The local set is optional. Without the recordings the public synth edition
// still builds, including its original charts, without remote audio requests.
export const records = typeof __SIDE_B_RECORDS__ === "undefined" ? null : __SIDE_B_RECORDS__;

// Each row is [milliseconds from sample zero, easy, medium, hard].
// Each difficulty lists lanes 0..3 from left to right. [] is a rest, [0,3] a pair.
// Keep the actual pick, drum and bass attacks, including their swing, on
// the audio clock. BPM is display metadata and never drives playback.
export function recordChart(track, difficulty) {
  const column = { easy: 1, normal: 2, hard: 3 }[difficulty];
  const notes = [];
  for (const row of track.events) {
    for (const lane of row[column]) notes.push({ at: row[0] / 1000, lane });
  }
  return notes;
}

// EBU R128 measurements cover the actual trimmed clips with both fades.
// A single gain per clip keeps dynamics intact and stays constant on resume.
export function playbackGain(track) {
  if (!track.record || !Number.isFinite(track.integratedLufs)) return 0.82;
  return Math.min(1, 10 ** ((-16 - track.integratedLufs) / 20));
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
