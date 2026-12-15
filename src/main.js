import "./style.css";
import { settleFrames } from "./startup.js";
import { lighting, spotlight, followSpot, projectFeed } from "./live.js";
import "./vinyl.css";
import "./pressing.css";
import { recordLayout, overRecord, pressingPose, recordMotor, stepRecord } from "./pressing.js";
import { spiralTrack } from "./spiral.js";
import Lenis from "lenis";
import { setupArcade } from "./arcade.js";
import { printArtwork } from "./prints.js";
import { makeVortex } from "./vortex.js";
import { makeCardArt } from "./card-art.js";
import { setupVinyl } from "./vinyl.js";

const $ = (selector) => document.querySelector(selector);
const root = document.documentElement;
const stage = $(".stage"),
  pin = $(".pin"),
  portrait = $(".portrait"),
  landing = $(".landing");
const panel = $(".panel"),
  layer = $(".case"),
  index = $("#index-list"),
  arcade = $("#arcade");
const parts = [...document.querySelectorAll(".content")];
const entries = parts.map((p) => ({
  name: p.dataset.name,
  color: p.dataset.color,
}));
const runway = $(".runway"), recordHome = $("#record-home");
$("#total").textContent = String(entries.length).padStart(2, "0");
const vinyl = setupVinyl($(".vinyl"), (open) => { state.gameOpen = open; });
// Device time only. A time zone may cover many cities, so never infer one.
const clockLine = $(".location");
const clockTime = $("#local-time");
const clockZone = $("#local-zone");
const syncProjects = projectFeed();
let clockTimer, ambient = lighting(new Date()), minute;
function updateLight(now) {
  const localMinute = now.getHours()*60 + now.getMinutes();
  if (localMinute === minute) return;
  minute = localMinute;
  ambient = lighting(now);
  root.style.setProperty("--key-light", "rgb(" + ambient.rgb.join(" ") + ")");
  root.style.setProperty("--grain-weight", String(ambient.grain));
  root.style.setProperty("--light-angle", ambient.angle + "rad");
}
function setTime() {
  clearTimeout(clockTimer);
  if (document.hidden) return;
  const now = new Date();
  updateLight(now);
  const two = (value) => String(value).padStart(2, "0");
  const local = [now.getHours(), now.getMinutes(), now.getSeconds()].map(two).join(":");
  const offset = -now.getTimezoneOffset();
  const minutes = Math.abs(offset);
  const utc = offset === 0 ? "UTC" :
    "UTC" + (offset < 0 ? "−" : "+") + two(Math.floor(minutes / 60)) + ":" + two(minutes % 60);
  // Resolve the current zone afresh so changing zones doesn't require a reload.
  let zone;
  try {
    zone = new Intl.DateTimeFormat("en-US", { timeZoneName: "long" })
      .formatToParts(now).find(part => part.type === "timeZoneName")?.value;
  } catch {
    // Numeric offsets also work in browsers with limited locale data.
  }
  if (!zone || zone === "Coordinated Universal Time") zone = utc;
  clockTime.dateTime = local;
  clockTime.textContent = local;
  const label = zone.length <= 24 ? zone : utc;
  if (clockZone.textContent !== label) clockZone.textContent = label;
  clockTime.setAttribute("aria-label", "Your local time " + local + ", " + zone);
  clockLine.hidden = false;
  clockTimer = setTimeout(setTime, 1000 - now.getMilliseconds());
}
setTime();
document.addEventListener("visibilitychange", setTime);
window.addEventListener("pageshow", setTime);
window.addEventListener("focus", setTime);
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const state = {
  get ambient() { return ambient; },
  target: 0,
  exitSlot: null,
  handoff: 0,
  blocked: true,
  caseId: -1,
  light: false,
  reduced: reduced.matches,
};
const clamp = (n) => Math.min(1, Math.max(0, n));
const ease = (t) => t * t * (3 - 2 * t);
const range = (n, start, end) => ease(clamp((n - start) / (end - start)));
let scroll,
  scene,
  art,
  active = -1,
  restore,
  returnProgress,
  drag;
const apertureScale = .72;
const motor = recordMotor();
let spot, desiredX, desiredY, layout, print, hovering = false;
let cx = 0.55,
  cy = 0.52;
let small, wide, maskSize, track, runwayLaps = 2;
let fallback, settleTimer, wakeFallback, flatPressing;
const transitions = new Map();
// The mask moves at screen resolution over a deliberately low-resolution print.
const source = $(".photo img");
function pixelPortrait() {
  const pixels = document.createElement("canvas");
  pixels.width = pixels.height = 136;
  const ctx = pixels.getContext("2d");
  if (!ctx || !source.naturalWidth) {
    source.classList.add("backup");
    return;
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, pixels.width, pixels.height);
  source.after(pixels);
  // A file-origin canvas may be tainted. Use the masked DOM version there.
  if (location.protocol !== "file:") print = pixels;
  wakeFallback?.();
}
const portraitReady = new Promise(resolve => {
  async function prepare() {
    // Decode off the rendering path when available. Cached images can
    // already be complete when the module starts.
    try { await source.decode?.(); } catch { /* Try the loaded image. */ }
    try { pixelPortrait(); } catch { source.classList.add("backup"); }
    resolve();
  }
  if (source.complete) prepare();
  else {
    source.addEventListener("load", prepare, { once: true });
    source.addEventListener("error", resolve, { once: true });
  }
});
printArtwork();
for (const button of document.querySelectorAll(".print")) {
  button.addEventListener("click", () => {
    const expanded = button.getAttribute("aria-expanded") !== "true";
    const title = button.closest("article").querySelector("h3").textContent;
    button.setAttribute("aria-expanded", String(expanded));
    button.setAttribute(
      "aria-label",
      (expanded ? "Close " : "Show ") + title + " project notes",
    );
    document.getElementById(button.getAttribute("aria-controls")).hidden =
      !expanded;
  });
}

setupArcade(arcade);
function setTheme(light) {
  state.light = light;
  root.dataset.theme = light ? "light" : "dark";
  $("#theme").ariaLabel = "Switch to " + (light ? "dark" : "light") + " theme";
  $('meta[name="theme-color"]').content = light ? "#f3f0e8" : "#101011";
}
try {
  setTheme(localStorage.getItem("sp-theme") === "light");
} catch {
  setTheme(false);
}
$("#theme").onclick = () => {
  setTheme(!state.light);
  try {
    localStorage.setItem("sp-theme", root.dataset.theme);
  } catch {}
};

function animate(el, keyframes, options) {
  if (state.reduced) return;
  transitions.get(el)?.cancel();
  transitions.set(el, el.animate(keyframes, options));
}
function focus(el) {
  el?.focus({ preventScroll: true });
}
function locked() {
  return state.caseId >= 0 || !index.inert || arcade.open;
}
function timelinePosition() {
  return state.handoff - 1 + state.target;
}
function updateLock() {
  state.blocked = locked() || state.handoff < 0.95 || state.exitSlot !== null;
  recordHome.hidden = !scene || state.blocked;
  if (locked()) { dismissReveal(); scroll?.stop(); }
  else if (scroll?.isStopped) scroll.start();
}
function viewport() {
  const w = pin.clientWidth,
    h = pin.clientHeight;
  small = w <= 760;
  wide = h <= 590 && w > h;
  layout = recordLayout(w,h,$(".intro").offsetTop);
  pin.style.setProperty("--print-radius",layout.radius+"px");
  pin.style.setProperty("--print-x", layout.x*100+"%");
  pin.style.setProperty("--print-y", layout.y*100+"%");
  pin.style.setProperty("--print-side", layout.side+"px");
  pin.style.setProperty("--portrait-dx", layout.faceX*layout.radius+"px");
  pin.style.setProperty("--portrait-dy", layout.faceY*layout.radius+"px");
  dismissReveal();
  spot = spotlight(layout.x, layout.y, state.reduced);
  maskSize = small && !wide
    ? Math.min(w * 0.41, h * 0.20, layout.radius)
    : Math.min(w * 0.184, h * 0.257);
  const progress = returnProgress ?? timelinePosition();
  const old = track;
  track = spiralTrack(h, entries.length);
  sizeRunway();
  if (old && (old.intro !== track.intro || old.step !== track.step)) {
    scroll?.resize();
    jumpTo(progress);
  }
  readScroll();
}
function sizeRunway() {
  // Extend only the empty spacer. The same six meshes and their textures are reused.
  runway.style.height = pin.clientHeight + track.pixels(runwayLaps * entries.length) + "px";
}
function jumpTo(position) {
  const y = track.pixels(position);
  if (scroll) scroll.scrollTo(y, { immediate: true, force: true });
  else window.scrollTo(0, y);
}
function configureMotion() {
  scroll?.destroy();
  scroll = null;
  state.reduced = reduced.matches;
  dismissReveal();
  if (!state.reduced) {
    scroll = new Lenis({
      autoRaf: true,
      naiveDimensions: true,
      lerp: 0.105,
      smoothWheel: true,
      syncTouch: false,
    });
  }
  updateLock();
}
function readScroll() {
  let progress = returnProgress ?? track.at(-runway.getBoundingClientRect().top);
  const previous = state.handoff;
  // The home button folds the current arrangement directly into the record.
  // When interrupted by a forward scroll, rejoin the same part of the deck.
  if (state.exitSlot !== null) {
    if (progress <= -1) state.exitSlot = null;
    else if (progress > 0) {
      progress += state.exitSlot;
      state.exitSlot = null;
      jumpTo(progress);
    }
  }
  // Add headroom before an inertial wheel/touch gesture reaches the native end.
  // Compact very long uninterrupted gestures before browser height limits.
  if (progress >= entries.length * 64 && !locked()) {
    progress = track.compact(progress);
    jumpTo(progress);
  }
  if (progress >= (runwayLaps - 1) * entries.length) {
    runwayLaps += 2;
    sizeRunway();
  }
  state.handoff = clamp(progress + 1);
  if (state.handoff > 0) hovering = false;
  state.target = Math.max(0, progress);
  updateLock();
  if (!scene) frame(state.target, -1, cx, cy, 0);
  clearTimeout(settleTimer);
  if (
    scroll &&
    !locked() &&
    !drag &&
    state.handoff > 0 &&
    state.handoff < 1
  ) {
    // Avoid leaving a stationary page in the small gap between readable scenes.
    settleTimer = setTimeout(() => {
      if (!locked() && !drag) travelTo(state.exitSlot !== null || state.handoff < previous ? -1 : 0);
    }, 420);
  } else if (!locked() && state.handoff === 1 && !drag) {
    settleTimer = setTimeout(() => {
      if (locked() || drag) return;
      // Reclaim complete turns only at rest, never during the normal wrap.
      if (state.target >= 3 * entries.length) {
        const position = track.compact(state.target);
        jumpTo(position);
        state.target = position;
        runwayLaps = 3;
        sizeRunway();
      }
      const nearest = Math.round(state.target);
      if (scroll && Math.abs(nearest - state.target) > .013) travelTo(nearest);
    }, 280);
  }
}
function travelTo(position, immediate = false) {
  if (position >= 0) state.exitSlot = null;
  const handoff = position < 0 || state.handoff < 1;
  if (scroll && !immediate)
    scroll.scrollTo(track.pixels(position), {
      force: true,
      duration: handoff ? 1.12 : .83,
      easing: handoff ? t => .5 - .5 * Math.cos(Math.PI * t) : t => 1 - (1 - t) ** 4,
    });
  else {
    jumpTo(position);
    readScroll();
  }
}
// The loader sits above a running scene. Animate only after the first
// texture uploads, font layout and portrait decode have settled.
function prepareLeadIn() {
  const cover = $(".lead-in");
  if (!cover) return;
  if (reduced.matches) {
    cover.hidden = true;
    return;
  }
  const events = new AbortController();
  const { signal } = events;
  const dismiss = () => {
    events.abort();
    cover.remove();
    opening = false;
  };
  const style = getComputedStyle(cover);
  if (style.visibility === "hidden" || style.animationName === "none") return dismiss();
  opening = true;
  const options = { passive: true, capture: true, signal };
  const skip = () => {
    if (!opening) return;
    // Start a skip at the current opacity, even mid-dissolve.
    cover.style.opacity = getComputedStyle(cover).opacity;
    cover.classList.add("skipping");
    opening = false;
  };
  for (const type of ["pointerdown", "wheel", "keydown", "scroll"])
    window.addEventListener(type, skip, options);
  window.addEventListener("pagehide", dismiss, options);
  reduced.addEventListener("change", dismiss, options);
  cover.addEventListener("animationend", event => {
    if (event.target === cover) dismiss();
  }, options);

  const earliest = performance.now() + 650;
  return async (rendered) => {
    await Promise.allSettled([rendered, portraitReady, document.fonts.ready]);
    if (signal.aborted || !opening) return;
    await settleFrames(requestAnimationFrame, earliest, signal);
    if (signal.aborted || !opening) return;
    if (locked() || state.handoff > 0 || window.scrollY > 0) return skip();
    window.addEventListener("resize", skip, options);
    const disc = cover.firstElementChild;
    disc.style.setProperty("--dx", (layout.x - .5) * pin.clientWidth + "px");
    disc.style.setProperty("--dy", (layout.y - .5) * pin.clientHeight + "px");
    disc.style.setProperty("--zoom", layout.radius / 70);
    cover.classList.add("cued");
  };
}
let opening = false;
const cue = prepareLeadIn();
function frame(display, hover, x, y, dt) {
  cx = x;
  cy = y;
  const h = state.handoff;
  if (hovering && h === 0 && !locked()) {
    followSpot(spot, desiredX, desiredY, dt, state.reduced, apertureScale);
  }
  // Never open the window on load, resize, navigation or reverse scroll.
  stepRecord(motor, dt, hovering && h === 0 && !locked(), state.reduced);
  const windowRadius = maskSize * spot.size;
  const pose = pressingPose(layout, {x:cx,y:cy}, pin.clientWidth, pin.clientHeight,
    h, h * track.intro, state.reduced, motor.reveal);
  if (!recordHome.hidden) {
    recordHome.style.left = pose.x * 100 + "%";
    recordHome.style.top = pose.y * 100 + "%";
    recordHome.style.width = 2 * pose.radius + "px";
  }
  portrait.hidden = !pose.face || !!(scene && print);
  if (!portrait.hidden) {
    portrait.style.setProperty("--x", spot.x * 100 + "%");
    portrait.style.setProperty("--y", spot.y * 100 + "%");
    portrait.style.setProperty("--radius", windowRadius + "px");
    portrait.style.opacity = pose.face;
  }
  const intro = 1 - range(h, 0.03, 0.43);
  landing.style.opacity = intro;
  landing.inert = h > 0.15;
  $(".intro").style.transform = state.reduced
    ? ""
    : "translateY(" + -25 * (1 - intro) + "px)";
  const show = state.caseId < 0 ? range(h, 0.68, 0.99) : 0;
  for (const el of [$(".caption"), $(".meter")]) {
    el.style.opacity = show;
    el.inert = show < 0.8 || !index.inert || state.exitSlot !== null;
  }
  stage.style.cursor =
    hover >= 0 && !state.blocked
      ? "pointer"
      : hovering
        ? "crosshair"
        : "default";
  const next = track.id(display);
  if (next !== active) {
    active = next;
    $("#current").textContent = entries[next].name;
    $("#counter").textContent = String(next + 1).padStart(2, "0");
    for (const el of [$("#current"), $("#counter")])
      animate(
        el,
        [
          { opacity: 0, translate: "0 22%" },
          { opacity: 1, translate: "0 0" },
        ],
        { duration: 400, easing: "cubic-bezier(.22,1,.36,1)" },
      );
    [...$(".meter").children].forEach((b, i) =>
      b.setAttribute("aria-current", i === next),
    );
    if (fallback) centerFallback(next);
  }
  if (fallback) {
    fallback.style.opacity = show;
    fallback.inert = show < 0.8 || !index.inert;
    const { cue } = pose;
    flatPressing.style.opacity = cue.alpha * (state.caseId < 0 ? 1 - show : 0);
    flatPressing.style.left = pose.x * 100 + "%";
    flatPressing.style.top = pose.y * 100 + "%";
    flatPressing.style.width = 2 * pose.radius + "px";
    flatPressing.style.rotate = pose.turn + "rad";
    flatPressing.style.setProperty("--turn", motor.angle + "rad");
  }
  return { pose, print, spot, windowRadius, angle: motor.angle + pose.turn };
}
function menu(open) {
  const wasInside = index.contains(document.activeElement);
  index.inert = !open;
  $("#index-toggle").setAttribute("aria-expanded", String(open));
  updateLock();
  if (open) focus(index.firstElementChild);
  else if (wasInside) focus($("#index-toggle"));
}
function openSection(id, hit) {
  const fromLanding = state.handoff < 0.95 || state.exitSlot !== null;
  if (state.caseId < 0)
    restore = index.inert ? document.activeElement : $("#index-toggle");
  menu(false);
  if (state.caseId < 0) {
    if (fromLanding) travelTo(id, true);
    // Focusing a dialog control can scroll the root even while Lenis is stopped.
    returnProgress = fromLanding ? id : timelinePosition();
  }
  state.caseId = id;
  syncProjects(entries[id].name === "Projects");
  updateLock();
  layer.inert = false;
  stage.inert = true;
  $("header").inert = true;
  landing.inert = true;
  layer.classList.toggle("projects", entries[id].name === "Projects");
  parts.forEach((el, i) => (el.hidden = i !== id));
  vinyl.setActive(parts[id].classList.contains("vinyl"));
  $("#section-name").textContent = entries[id].name;
  panel.scrollTop = 0;
  animate(
    $(".panel-inner"),
    [
      { opacity: 0, transform: "translateY(20px)" },
      { opacity: 1, transform: "none" },
    ],
    {
      duration: 580,
      delay: 180,
      fill: "backwards",
      easing: "cubic-bezier(.22,1,.36,1)",
    },
  );
  if (scene) scene.open(id, hit);
  else if (art) {
    const img = new Image();
    img.alt = "";
    img.src = art[id].toDataURL();
    $(".slot").replaceChildren(img);
  }
  focus($("#close"));
}
function closeSection() {
  vinyl.setActive(false);
  state.caseId = -1;
  syncProjects(false);
  layer.inert = true;
  stage.inert = false;
  $("header").inert = false;
  scene?.open(-1);
  updateLock();
  jumpTo(returnProgress);
  returnProgress = undefined;
  readScroll();
  focus(restore?.closest("header") ? restore : stage);
}
function step(delta) {
  openSection((state.caseId + delta + entries.length) % entries.length);
}
entries.forEach((entry, i) => {
  const row = document.createElement("button");
  row.innerHTML = "<small>0" + (i + 1) + "</small>" + entry.name;
  row.onclick = () => openSection(i);
  index.append(row);
  const tick = document.createElement("button");
  tick.ariaLabel = "Go to " + entry.name;
  tick.onclick = () => travelTo(track.nearest(state.target, i));
  $(".meter").append(tick);
});
$("#index-toggle").onclick = () => menu(index.inert);
document
  .querySelectorAll("[data-open]")
  .forEach(
    (button) =>
      (button.onclick = () => openSection(Number(button.dataset.open))),
  );
$("#current").onclick = () => openSection(active);
$("#explore").onclick = () => travelTo(0);
function goHome() {
  menu(false);
  clearTimeout(settleTimer);
  dismissReveal();
  if (scene && state.handoff === 1 && scroll && state.exitSlot === null) {
    // Rebase only the scroll distance. Freeze the visible card positions
    // so the reverse animation takes one handoff, regardless of lap count.
    state.exitSlot = state.target;
    scroll.stop();
    scroll.start();
    jumpTo(0);
    readScroll();
  }
  focus(stage);
  travelTo(-1);
}
$(".signature").onclick = recordHome.onclick = goHome;
$("#close").onclick = closeSection;
$("#previous").onclick = () => step(-1);
$("#next").onclick = () => step(1);
layer.onclick = (e) => {
  if (e.target === layer) closeSection();
};
document.addEventListener("pointerdown", (e) => {
  if (!index.inert && !e.target.closest("#index-toggle,#index-list"))
    menu(false);
});
function dismissReveal() {
  hovering = false;
  motor.aperture = motor.reveal = 0;
  portrait.hidden = true;
  wakeFallback?.();
}
function pointAtRecord(e) {
  if (opening || state.handoff > 0 || locked() || !e.isPrimary) return;
  const bounds = pin.getBoundingClientRect();
  const x = (e.clientX - bounds.left) / bounds.width;
  const y = (e.clientY - bounds.top) / bounds.height;
  if (e.target.closest("header,.foot") || !overRecord(layout,bounds.width,bounds.height,x,y)) {
    hovering = false;
  } else {
    // Start each entry at the actual hit point, never sweep in from the spindle.
    if (!hovering && motor.reveal < .02) spot = spotlight(x,y,state.reduced);
    desiredX = x;
    desiredY = y;
    hovering = true;
  }
  wakeFallback?.();
}
pin.addEventListener("pointermove",pointAtRecord);
pin.addEventListener("pointerdown",pointAtRecord);
function releaseRecord() {
  hovering = false;
  wakeFallback?.();
}
pin.addEventListener("pointerup",e => {
  if (e.pointerType === "touch") releaseRecord();
});
pin.addEventListener("pointercancel",releaseRecord);
pin.addEventListener("pointerleave",releaseRecord);
window.addEventListener("blur",dismissReveal);
document.addEventListener("visibilitychange",dismissReveal);
stage.onpointerdown = (e) => {
  if (e.button === 0 && !state.blocked) drag = { x: e.clientX, y: e.clientY };
};
stage.addEventListener("pointermove", (e) => {
  if (!drag || e.pointerType !== "mouse" || !e.buttons) return;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) drag.moved = true;
  if (drag.moved) {
    stage.setPointerCapture(e.pointerId);
    const y = window.scrollY - e.movementX * 1.2 - e.movementY * 1.7;
    if (scroll) scroll.scrollTo(y, { immediate: true });
    else window.scrollTo(0, y);
  }
});
stage.onpointercancel = () => (drag = null);
stage.onpointerup = (e) => {
  const click =
    drag &&
    !drag.moved &&
    Math.hypot(drag.x - e.clientX, drag.y - e.clientY) < 6;
  drag = null;
  if (!click) readScroll();
  if (click && !state.blocked) {
    const hit = scene?.hit(e);
    if (hit) openSection(hit.id, hit.j);
  }
};
document.addEventListener("keydown", (e) => {
  if (arcade.open || e.defaultPrevented) return;
  if (e.key === "Escape") {
    if (state.caseId >= 0) closeSection();
    else menu(false);
    return;
  }
  if (state.caseId >= 0 || !index.inert) {
    const container = state.caseId >= 0 ? layer : index;
    if (e.key === "Tab") {
      const list = [...container.querySelectorAll("a,button,input,summary")].filter(
        (el) => el.getClientRects().length,
      );
      if (e.shiftKey && document.activeElement === list[0]) {
        e.preventDefault();
        focus(list.at(-1));
      } else if (!e.shiftKey && document.activeElement === list.at(-1)) {
        e.preventDefault();
        focus(list[0]);
      }
    }
    if (state.caseId >= 0 && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      step(e.key === "ArrowRight" ? 1 : -1);
    }
    return;
  }
  if (e.target !== stage && e.target !== document.body) return;
  const moves = {
    ArrowRight: 1,
    ArrowDown: 1,
    PageDown: 1,
    ArrowLeft: -1,
    ArrowUp: -1,
    PageUp: -1,
  };
  if (e.key in moves) {
    e.preventDefault();
    const current = state.handoff < .9 ? -1 : Math.round(state.target);
    travelTo(Math.max(-1, current + moves[e.key]));
  }
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    if (state.handoff < 0.9) travelTo(0);
    else openSection(active);
  }
});
arcade.addEventListener("arcadeopen", updateLock);
arcade.addEventListener("close", updateLock);
for (const type of ["wheel", "touchmove"])
  window.addEventListener(
    type,
    (e) => {
      if (locked() && !e.target.closest(".panel,#index-list,#arcade"))
        e.preventDefault();
    },
    { passive: false },
  );
addEventListener("resize", viewport);
document.fonts.ready?.then(() => { if (layout?.phone) viewport(); });
addEventListener("scroll", readScroll, { passive: true });
reduced.addEventListener("change", configureMotion);
viewport();
configureMotion();
function centerFallback(i) {
  const card = fallback.children[i];
  fallback.scrollLeft =
    card.offsetLeft + (card.offsetWidth - fallback.clientWidth) / 2;
}
async function start() {
  art = await makeCardArt(entries);
  // Present the spinner between canvas painting and WebGL setup.
  if (opening) await new Promise(requestAnimationFrame);
  try {
    scene = makeVortex(stage, $(".slot"), art, entries, state, frame);
    cue?.(scene.ready);
    updateLock();
    if (state.caseId >= 0) scene.open(state.caseId);
  } catch (error) {
    console.warn("Using the accessible card strip.", error);
    fallback = document.createElement("div");
    fallback.className = "fallback";
    flatPressing = document.createElement("div");
    flatPressing.className = "flat-pressing";
    flatPressing.setAttribute("aria-hidden", "true");
    stage.replaceChildren(fallback);
    stage.append(flatPressing);
    art.forEach((canvas, i) => {
      const button = document.createElement("button"),
        img = new Image();
      img.src = canvas.toDataURL();
      img.alt = entries[i].name;
      button.append(img);
      button.onclick = () => openSection(i);
      fallback.append(button);
    });
    centerFallback(active);
    if (state.caseId >= 0) openSection(state.caseId);
    let lastStamp;
    function tick(stamp) {
      const dt = lastStamp ? Math.min(.05, (stamp - lastStamp) / 1000) : .016;
      lastStamp = stamp;
      frame(state.target, -1, 0.55, 0.52, dt);
      if (
        !state.reduced &&
        state.handoff === 0 &&
        !locked() &&
        (!hovering || motor.speed > 0 || motor.reveal !== 1 ||
          (hovering && Math.hypot(desiredX - spot.x, desiredY - spot.y, apertureScale - spot.size) > 0.0001))
      ) {
        fallbackFrame = requestAnimationFrame(tick);
      } else { lastStamp = 0; fallbackFrame = 0; }
    }
    let fallbackFrame = 0;
    function wake() {
      if (!fallbackFrame) fallbackFrame = requestAnimationFrame(tick);
    }
    wakeFallback = wake;
    pin.addEventListener("click", wake);
    addEventListener("scroll", wake);
    reduced.addEventListener("change", wake);
    tick();
    cue?.(Promise.allSettled([...fallback.children].map(button => button.firstElementChild?.decode?.())));
  }
}
start();
