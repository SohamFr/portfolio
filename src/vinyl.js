import { records, loadRecord, playbackGain } from "./records.js";
import { chart, edition, jaipur, keyClick, singles } from "./music.js";
import { makeDeck, waveform } from "./deck-art.js";
import { arrange, newRound, makeHighway } from "./lanes.js";

import { sideBKeys } from "./side-b-keys.js";
import { audioSync, audibleTime } from "./audio-sync.js";
export { audibleTime };

export function setupVinyl(panel, onStageChange) {
  const find = (selector) => panel.querySelector(selector);
  const board = find("#turntable"),
    canvas = find("#vinyl-art"),
    highway = find("#highway");
  const play = find("#start-round"),
    choose = find("#choose-song"),
    input = find("#song");
  const songs = ["original", ...Object.keys(singles)],
    sounds = find("#clicks"),
    clickBuffers = [],
    save = find("#press"),
    status = find("#deck-status");
  const restart = find("#restart"),
    leave = find("#leave-song");
  const flash = find("#judgement"),
    title = find("#track-title");
  const life = find("#life"),
    result = find("#round-result");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const levels = ["easy", "normal", "hard"],
    keys = sideBKeys(find);
  let difficulty = "normal",
    mode = "idle",
    active = false,
    version = 0;
  let audio,
    source,
    selected,
    scene,
    draw,
    track,
    round,
    field,
    animation,
    started,
    elapsed = 0,
    best = 0,
    lastHit = -1;
  const credit = find(".record-credit"), trigger = find("#credit-toggle");
  let loading, resultKey, audible = true;
  const sync = audioSync(find, enable, () => audio);
  function showCredit(open) {
    trigger.setAttribute("aria-expanded", String(open));
    credit.dataset.open = String(open);
  }
  trigger.onclick = () => showCredit(credit.dataset.open !== "true");
  credit.onpointerleave = event => { if (event.pointerType === "mouse") showCredit(false); };
  credit.onfocusout = event => { if (!credit.contains(event.relatedTarget)) showCredit(false); };
  credit.onkeydown = event => {
    if (event.key === "Escape" && credit.dataset.open === "true") {
      event.preventDefault();
      event.stopPropagation();
      trigger.focus({preventScroll:true});
      showCredit(false);
    }
  };
  sounds.onclick = () => {
    audible = !audible;
    sounds.setAttribute("aria-pressed", String(audible));
  };
  function strike(lane, button) {
    if (!reduce.matches) button.animate?.([
      {transform:"translateY(4px)",filter:"brightness(1.18)"},
      {transform:"translateY(4px)",offset:.34},
      {transform:"translateY(0)"}
    ],{duration:155,easing:"ease-out"});
    if(!audible || !audio?.createBuffer) return;
    if(!clickBuffers[lane]) {
      const data = keyClick(lane);
      const buffer = audio.createBuffer(1,data.length,24000);
      buffer.copyToChannel(data,0);
      clickBuffers[lane] = buffer;
    }
    const click = audio.createBufferSource();
    click.buffer = clickBuffers[lane];
    click.connect(audio.destination);
    click.start();
  }
  async function checkKey(i) {
    if(!active || play.disabled || mode==="playing" || mode==="paused") return;
    try {
      if(audible) await enable();
      if(active) strike(i,find("#check"+i));
    } catch {
      status.textContent = "Key sounds unavailable in this browser.";
    }
  }
  function bestKey() {
    return "sp-side-b-v2-" + resultKey + "-" + difficulty;
  }
  function refreshBest() {
    try {
      best = Number(localStorage.getItem(bestKey())) || 0;
    } catch {
      best = 0;
    }
  }
  function stage(open) {
    onStageChange(active);
    showCredit(false);
    credit.hidden = !open || !track?.record;
    panel.classList.toggle("in-game", open);
    highway.hidden = !open;
    board.hidden = open;
    restart.hidden = leave.hidden = !open;
    if (open) {
      find("#rules").open = false;
      const parent = panel.closest?.(".panel");
      if (parent) parent.scrollTop = 0;
    }
  }
  function score() {
    const stats = round?.stats;
    const hp = stats?.life ?? 100;
    life.setAttribute("aria-valuenow", String(hp));
    find("#life i").style.transform = "scaleX(" + hp / 100 + ")";
    find("#life-value").textContent = String(hp);
    find(".life-strip").dataset.low = String(hp <= 30);
    result.hidden = mode !== "finished";
    find("#wave").hidden = !result.hidden;
    if (!result.hidden) {
      result.dataset.failed = String(!hp);
      find("#letter-grade").textContent = round.grade();
      find("#outcome").textContent = hp ? "Cleared" : "Failed";
      find("#accuracy").textContent = round.percent();
    }
    find("#hits").textContent =
      String(stats?.points || 0).padStart(6, "0") + " pts";
    find("#streak").textContent =
      mode === "finished"
        ? stats.longest + "× max"
        : (stats?.combo || 0) + "× combo";
    find("#record-best").textContent =
      mode === "playing" || mode === "paused"
        ? round.percent()
        : "Best " + best;
  }
  // Frames, scoring, misses and pause/resume share the same corrected clock.
  function playhead(eventTime) {
    return audibleTime(audio, eventTime) - started - sync.offset;
  }
  function clock() {
    return mode === "playing" ? Math.max(elapsed, playhead()) : elapsed;
  }
  function paint() {
    const t = clock(),
      length = track?.duration || (48 * 60) / scene.bpm;
    if (mode === "playing" || mode === "paused") {
      field.draw(
        round,
        t,
        { easy: 1.55, normal: 1.16, hard: 0.93 }[difficulty],
        reduce.matches,
      );
      if (t - lastHit > 0.38) {
        const hint = t < 1.25 ? keys.labels().join("  ") : "";
        if (flash.textContent !== hint) flash.textContent = hint;
      }
    } else draw(round, track.record && difficulty === "normal" ? "medium" : difficulty);
    const remaining = Math.max(0, Math.ceil(length - t));
    const timer = find("#runtime");
    const label = Math.floor(remaining / 60) + ":" + String(remaining % 60).padStart(2, "0");
    if (timer.textContent !== label) timer.textContent = label;
    find(".game-meter i").style.transform =
      "scaleX(" + Math.min(1, t / length) + ")";
  }
  function silence() {
    cancelAnimationFrame(animation);
    if (source) {
      source.onended = null;
      source.stop();
      source.disconnect();
      source = null;
    }
  }
  // Prepare the cover after painting the final score. A native download
  // link also supports Save link as, without synthesizing a second click.
  let sleeveURL, sleeveGeneration = 0;
  function clearSleeve() {
    sleeveGeneration++;
    save.hidden = true;
    save.removeAttribute?.("href");
    if (sleeveURL) URL.revokeObjectURL(sleeveURL);
    sleeveURL = null;
  }
  function prepareSleeve() {
    const generation = ++sleeveGeneration;
    const ready = blob => {
      if (generation !== sleeveGeneration || !active || mode !== "finished") return;
      save.href = blob ? (sleeveURL = URL.createObjectURL(blob)) : canvas.toDataURL();
      save.hidden = false;
    };
    if (canvas.toBlob && typeof URL?.createObjectURL === "function") canvas.toBlob(ready,"image/png");
    else ready(null);
  }
  function menu() {
    keys.done();
    silence();
    stage(false);
    mode = "idle";
    field = null;
    round = null;
    elapsed = 0;
    lastHit = -1;
    play.textContent = "Play";
    clearSleeve();
    flash.textContent = "";
    flash.dataset.grade = "";
    refreshBest();
    score();
    paint();
    status.textContent = selected
      ? "Level ready · " +
        arrange(track, difficulty).length +
        " notes · Processed on this device"
      : track.record
        ? (difficulty === "hard" ? "Pairs & fills" : difficulty === "normal" ? "Offbeats" : "Main beats") + "  ·  " + arrange(track, difficulty).length + " notes"
        : (scene.title ? scene.name+"  ·  "+scene.bpm+" BPM" : "Jaipur changes with the time of day") + "  ·  " + arrange(track, difficulty).length + " notes";
  }
  function setTrack(data = null, name = "", id = "original") {
    scene = singles[id] || edition();
    selected = !!data;
    const cut = !data && records?.[id];
    if (cut) {
      const title = id === "original" ? "Jaipur" : scene.title;
      scene = {...scene, title, name: "Side B", bpm:cut.bpm};
      track = {...cut, record:id, offset:0, rate:44100, notes:cut.events.map(([ms]) => ms / 1000)};
      find("#credit-line").textContent = cut.title + "  ·  " + cut.artist;
    } else {
      track = data || {...jaipur(scene), offset:0};
      find("#credit-line").textContent = "";
    }
    waveform(find("#wave"), selected ? track.buffer.getChannelData(track.waveChannel) : track.pcm,
      selected ? track.buffer.sampleRate : track.rate, track);
    choose.setAttribute("aria-pressed", String(selected));
    for(const song of songs)
      find("#"+song).setAttribute("aria-pressed",String(!selected && song===id));
    // Save only a rhythm fingerprint and score, never the chosen file name.
    resultKey = selected
      ? "guest-" +
        track.notes
          .reduce(
            (v, t) => Math.imul(v ^ Math.round(t * 100), 16777619) >>> 0,
            2166136261,
          )
          .toString(36)
      : cut ? "record-" + id + "-" + cut.sha256.slice(0,12) + (cut.chartRevision ? "-v" + cut.chartRevision : "") : scene.title || scene.name;
    title.textContent = name || (scene.title ? scene.title+" / "+scene.bpm+" BPM" : "Jaipur / " + scene.name);
    draw = makeDeck(canvas, scene, selected, track);
    if(!reduce.matches) canvas.animate?.([{transform:"translateX(-4%)",opacity:.6},{transform:"translateX(0)"}],{duration:340,easing:"ease-out"});
    menu();
  }
  function finish() {
    if (mode !== "playing") return;
    // Resolve any final notes if audio ended between frames. On failure the
    // round is frozen, so unplayed notes never count as extra misses.
    const stop = Math.min(clock(), track.duration);
    round.expire(track.duration + 0.25);
    const { hit, points, perfect, life, miss, errors } = round.stats;
    elapsed = life ? track.duration : stop;
    mode = "finished";
    silence();
    flash.textContent = "";
    flash.dataset.grade = "";
    stage(false);
    if (life && points > best) {
      best = points;
      try {
        localStorage.setItem(bestKey(), String(best));
      } catch {}
    }
    play.textContent = life ? "Replay" : "Retry";
    score();
    paint();
    prepareSleeve();
    status.textContent = (life ? "Grade " : "Out of life · Grade ") +
      round.grade() + " · " + perfect + " perfect · " + (hit - perfect) +
      " good · " + miss + " missed" + (errors ? " · " + errors + " extra" : "");
    status.focus({ preventScroll: true });
  }
  function judgeText(text, time) {
    lastHit = time;
    flash.textContent = text;
    flash.dataset.grade = text;
    if (!reduce.matches)
      flash.animate?.([{scale:"1.13"},{scale:"1"}],{duration:145,easing:"ease-out"});
    score();
  }
  function outputChanged() {
    if (mode === "playing") pause();
    sync.forget();
    if (mode === "paused") status.textContent = "Audio output changed · Resume or recalibrate in Track menu";
  }
  function frame() {
    if (mode !== "playing") return;
    if (sync.changed(audio)) return outputChanged();
    const t = clock();
    if (t >= track.duration) {
      finish();
      return;
    }
    if (round.expire(t)) {
      if (!round.stats.life) return finish();
      judgeText("Miss", t);
    }
    paint();
    animation = requestAnimationFrame(frame);
  }
  function pause() {
    if (mode !== "playing") return;
    elapsed = clock();
    mode = "paused";
    silence();
    play.textContent = "Resume";
    paint();
    flash.textContent = "Paused";
    flash.dataset.grade = "Paused";
    status.textContent = "Press Space to resume";
  }
  function tap(lane, eventTime) {
    if (mode !== "playing") return;
    if (credit.dataset.open === "true") showCredit(false);
    const t = playhead(eventTime);
    if (t < elapsed) return;
    if (t < round.notes[0].at - .19) {
      strike(lane, find("#lane" + lane));
      return;
    }
    const grade = round.tap(lane,t);
    if (!round.stats.life) return finish();
    field.light(lane,t,grade);
    strike(lane,find("#lane"+lane));
    judgeText(grade,t);
  }
  function busy(yes) {
    play.disabled = choose.disabled = board.disabled = restart.disabled = yes;
    find("#audio-sync").disabled = find("#remap").disabled = find("#reset-keys").disabled = yes;
    for (const level of [...levels,...songs]) find("#" + level).disabled = yes;
  }
  async function enable() {
    if (!audio) {
      audio = new AudioContext({latencyHint:"interactive"});
      audio.addEventListener?.("sinkchange", outputChanged);
    }
    if (audio.state !== "running") await audio.resume();
    return audio;
  }
  async function toggle() {
    if (mode === "playing") {
      pause();
      return;
    }
    if (!active || play.disabled) return;
    const id = ++version;
    keys.done();
    busy(true);
    try {
      await enable();
      if (!active || id !== version) return;
      if (track.record && !track.buffer) {
        status.textContent = "Loading " + scene.title + "…";
        loading = new AbortController();
        const controller = loading;
        const timeout = setTimeout(() => controller.abort(), 30000);
        try {
          const buffer = await loadRecord(audio, track, controller.signal);
          if (!active || id !== version) return;
          track.buffer = buffer;
        } finally {
          clearTimeout(timeout);
          if (loading === controller) loading = null;
        }
      }
      if (!track.buffer) {
        const buffer = audio.createBuffer(1,track.pcm.length,track.rate);
        buffer.copyToChannel(track.pcm,0);
        track.buffer = buffer;
      }
      sync.changed(audio);
      if (mode !== "paused") {
        elapsed = 0;
        lastHit = -1;
        round = newRound(arrange(track, difficulty));
        field = makeHighway(find("#lanes"));
      }
      stage(true);
      clearSleeve();
      flash.textContent = "";
      flash.dataset.grade = "";
      const start = audio.currentTime + (mode === "paused" ? 0.7 : 0.06),
        duration = track.duration - elapsed;
      mode = "playing";
      if (duration <= 0) {
        finish();
        return;
      }
      source = audio.createBufferSource();
      source.buffer = track.buffer;
      const gain = audio.createGain();
      const level = playbackGain(track);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(
        level,
        start + Math.min(0.03, duration / 3),
      );
      gain.gain.setValueAtTime(
        level,
        start + duration - Math.min(0.32, duration / 2),
      );
      gain.gain.linearRampToValueAtTime(0, start + duration);
      source.connect(gain);
      gain.connect(audio.destination);
      started = start - elapsed;
      // The render thread can finish while the last samples are still queued.
      // The animation frame finishes the round when that audio is audible.
      source.onended = () => {
        if (!audio?.getOutputTimestamp && !audio?.outputLatency && !audio?.baseLatency && !sync.offset) finish();
      };
      source.start(start, track.offset + elapsed, duration);
      play.textContent = "Pause";
      status.textContent = track.record
        ? (difficulty === "hard" ? "Space to pause · Hit pairs together" : "Space to pause · Tap at the line")
        : "Space to pause · Hit paired notes together";
      score();
      frame();
    } catch (error) {
      if (!active || id !== version) return;
      menu();
      status.textContent = track.record
        ? "Couldn’t load this record. Retry or choose another song."
        : "Couldn’t play audio here. Try another browser.";
    } finally {
      if (id === version) busy(false);
    }
  }
  play.onclick = board.onclick = toggle;
  restart.onclick = () => {
    silence();
    mode = "idle";
    toggle();
  };
  leave.onclick = () => {
    version++;
    busy(false);
    menu();
  };
  for (const level of levels) {
    find("#" + level).onclick = () => {
      if (difficulty === level) return;
      difficulty = level;
      for (const l of levels)
        find("#" + l).setAttribute("aria-pressed", String(level === l));
      menu();
    };
  }
  keys.labels().forEach((_, i) => {
    find("#check"+i).onclick = () => {
      if (!play.disabled && !keys.select(i)) checkKey(i);
    };
    const pad = find("#lane" + i);
    pad.onpointerdown = (e) => {
      if (e.button === 0) {
        e.preventDefault();
        tap(i, e.timeStamp);
      }
    };
    pad.onclick = (e) => {
      if (e.detail === 0) tap(i, e.timeStamp);
    };
  });
  document.addEventListener("keydown", (e) => {
    if (!active || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (keys.capture(e)) {
      if (e.key.startsWith("Arrow")) e.preventDefault();
      return;
    }
    const i = keys.lane(e);
    if (!["playing","paused"].includes(mode)) {
      if (i >= 0) {
        e.preventDefault();
        if (!e.repeat) checkKey(i);
      }
      return;
    }
    if (
      i < 0 &&
      !["Space", "Escape", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.code)
    )
      return;
    e.preventDefault();
    if (e.repeat) return;
    if (i >= 0) tap(i, e.timeStamp);
    else if (e.code === "Space") toggle();
    else if (e.code === "Escape") {
      if (mode === "playing") pause();
      else menu();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      sync.close();
      pause();
    }
  });
  choose.onclick = () => {
    keys.done();
    pause();
    input.click();
  };
  for (const id of songs) find("#"+id).onclick = () => setTrack(null,"",id);
  input.onchange = async () => {
    const file = input.files[0];
    input.value = "";
    if (!file || !active) return;
    if (file.size > 45 * 1024 * 1024) {
      status.textContent = "Choose an audio file smaller than 45 MB.";
      return;
    }
    const id = ++version;
    busy(true);
    status.textContent = "Finding the strongest beats on this device…";
    try {
      await enable();
      if (id !== version || !active) return;
      const data = await file.arrayBuffer();
      if (id !== version || !active) return;
      const buffer = await audio.decodeAudioData(data);
      if (id !== version || !active) return;
      const level = chart(buffer);
      setTrack({ ...level, buffer }, file.name.replace(/\.[^.]+$/, ""));
    } catch (error) {
      if (id === version)
        status.textContent =
          error.constructor === Error
            ? error.message
            : "Can’t read that audio. Try an MP3 or WAV.";
    } finally {
      if (id === version) busy(false);
    }
  };
  return {
    setActive(open) {
      if (active === open) return;
      active = open;
      if (open) {
        setTrack();
        return;
      }
      version++;
      loading?.abort();
      sync.close();
      keys.done();
      stage(false);
      clearSleeve();
      silence();
      busy(false);
      mode = "idle";
      track = round = field = draw = null;
      clickBuffers.length = 0;
      find("#wave").getContext("2d").clearRect(0,0,1024,110);
      find("#rules").open = false;
      find(".sleeve-notes details").open = false;
      selected = false;
      title.textContent = "";
      flash.textContent = "";
      status.textContent = "";
      if (audio) {
        audio.removeEventListener?.("sinkchange", outputChanged);
        audio.close().catch(() => {});
        audio = null;
      }
    },
  };
}
