// A speaker timestamp already includes the device delay. Only subtract
// reported latencies on the fallback path, never on top of that timestamp.
function latency(seconds) {
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
}
function reportedDelay(audio) {
  return latency(audio.baseLatency) + latency(audio.outputLatency);
}
export function audibleTime(audio, eventTime, now = globalThis.performance?.now() ?? 0) {
  const current = audio.currentTime;
  const time = eventTime > 0 && eventTime <= now && now - eventTime < 250 ? eventTime : now;
  let stamp;
  try { stamp = audio.getOutputTimestamp?.(); } catch {}
  const fresh = stamp?.performanceTime > 0 && Math.abs(now - stamp.performanceTime) < 500
    && stamp.contextTime > 0 && stamp.contextTime <= current;
  const output = fresh
    ? stamp.contextTime + (time - stamp.performanceTime) / 1000
    : current - reportedDelay(audio) - (now - time) / 1000;
  return Math.max(0, Math.min(current, output));
}

// Space the clicks far enough apart to distinguish a delayed tap from an
// early tap on the next beat. Skipped beats and double taps don't shift phase.
const interval = .85, beats = 13, target = 8;
export function tapSeries(start) {
  const taps = [];
  let lastBeat = -1;
  return time => {
    const beat = Math.floor((time - start + .26) / interval);
    const residual = (time - start - beat * interval) * 1000;
    if (beat <= lastBeat || beat >= beats || residual < -220 || residual > 540) return;
    lastBeat = beat;
    taps.push(residual);
    if (taps.length < target) return { count: taps.length };
    const sorted = taps.slice().sort((a,b) => a-b);
    const median = (sorted[3] + sorted[4]) / 2;
    const consistent = taps.filter(v => Math.abs(v - median) <= 65).length >= 6;
    return { count: target, ms: consistent && median >= -200 && median <= 500
      ? Math.round(median / 5) * 5 : null };
  };
}

function metronome(audio) {
  const rate = audio.sampleRate;
  const buffer = audio.createBuffer(1, Math.ceil(beats * interval * rate), rate);
  const pcm = buffer.getChannelData(0);
  for (let beat = 0; beat < beats; beat++) {
    const at = Math.round(beat * interval * rate);
    for (let i = 0; i < rate * .055; i++) {
      const t = i / rate;
      pcm[at+i] = .38 * Math.sin(2 * Math.PI * 950 * t) * Math.exp(-120 * t);
    }
  }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  return source;
}

export function audioSync(find, enable, currentAudio) {
  const dialog = find("#sync-panel"), open = find("#audio-sync");
  const tap = find("#sync-tap"), progress = find("#sync-progress i");
  const status = find("#sync-status"), slider = find("#sync-offset");
  const apply = find("#sync-apply"), reset = find("#sync-reset");
  let correction = 0, baseline, source, collect, pending = 0, timeout;
  function display(ms) {
    slider.value = String(ms);
    const label = (ms > 0 ? "+" : "") + ms + " ms";
    find("#sync-value").textContent = label;
    slider.setAttribute("aria-valuetext", label);
  }
  function stop() {
    pending++;
    clearTimeout(timeout);
    if (source) {
      source.stop();
      source.disconnect();
      source = null;
    }
    collect = null;
    tap.dataset.running = "false";
    tap.textContent = "Start clicks";
    tap.disabled = slider.disabled = apply.disabled = false;
  }
  function select(ms, message) {
    stop();
    display(ms);
    progress.style.transform = "scaleX(0)";
    status.textContent = message;
  }
  function close() {
    stop();
    if (dialog.open) dialog.close();
  }
  open.onclick = () => {
    select(correction, correction ? "Using your adjustment on top of automatic timing." :
      "Automatic timing is on. Calibrate only if the beat feels off.");
    dialog.showModal();
    tap.focus({preventScroll:true});
  };
  find("#sync-close").onclick = close;
  dialog.oncancel = event => { event.preventDefault(); close(); };
  reset.onclick = () => select(0, "Press Apply to use automatic timing alone.");
  slider.oninput = () => {
    display(Number(slider.value));
    status.textContent = "Press Apply to use this adjustment.";
  };
  apply.onclick = () => {
    correction = Number(slider.value);
    baseline = currentAudio()?.outputLatency;
    open.dataset.tuned = String(correction !== 0);
    close();
  };
  async function start() {
    const id = ++pending;
    tap.disabled = slider.disabled = apply.disabled = true;
    progress.style.transform = "scaleX(0)";
    status.textContent = "Starting clicks…";
    try {
      const audio = await enable();
      if (pending !== id || !dialog.open) return;
      source = metronome(audio);
      const first = audio.currentTime + .45;
      const measure = tapSeries(first);
      source.start(first);
      collect = event => {
        const result = measure(audibleTime(audio, event.timeStamp));
        if (!result) return;
        progress.style.transform = "scaleX(" + result.count / target + ")";
        tap.textContent = "Tap · " + result.count + " / " + target;
        if (result.count < target) return;
        stop();
        if (result.ms === null) {
          status.textContent = "Timing varied too much. Listen for a few clicks and try again.";
        } else {
          display(result.ms);
          status.textContent = "Measured " + find("#sync-value").textContent + ". Press Apply to use it.";
        }
      };
      tap.dataset.running = "true";
      tap.textContent = "Tap · 0 / 8";
      tap.disabled = false;
      tap.focus({preventScroll:true});
      status.textContent = "Follow the sound. You can skip the first few clicks.";
      timeout = setTimeout(() => {
        stop();
        status.textContent = "Fewer than 8 taps. Start again when you’re ready.";
      }, (beats * interval + 1.5) * 1000);
    } catch {
      if (id !== pending) return;
      stop();
      status.textContent = "Audio unavailable. You can still adjust the slider.";
    }
  }
  // The last pointer tap also emits a click. Never restart on that click.
  let tapped = false;
  tap.onpointerdown = event => {
    tapped = !!collect && event.button === 0 && event.isPrimary !== false;
    if (tapped) collect(event);
  };
  tap.onclick = event => {
    if (event.detail && tapped) { tapped = false; return; }
    if (!collect) return start();
    if (!event.detail) collect(event);
  };
  dialog.onkeydown = event => {
    event.stopPropagation();
    if (event.key === "Escape") { event.preventDefault(); close(); }
    else if (collect && (event.code === "Space" || (event.key === "Enter" && event.target === tap))) {
      event.preventDefault();
      if (!event.repeat) collect(event);
    }
  };
  function forget() {
    correction = 0;
    baseline = undefined;
    open.dataset.tuned = "false";
    if (dialog.open) select(0, "Output changed. Calibrate again on your new device.");
  }
  return {
    close, forget,
    get offset() { return correction / 1000; },
    // A route can change without a sinkchange event. Discard a stale
    // adjustment if the browser reports a substantially different delay.
    changed(audio) {
      if (!correction || !Number.isFinite(audio.outputLatency)) return false;
      baseline ??= audio.outputLatency;
      if (Math.abs(audio.outputLatency - baseline) < .075) return false;
      forget();
      return true;
    },
  };
}
