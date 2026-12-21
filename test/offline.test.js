import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

// Exercise the actual direct-open script with no WebGL, storage, network or audio device.
// Only the browser/platform interfaces are stubbed. The input is synthesized in memory.
test("offline boot, reduced motion, section navigation, guest song and sleeve export", async () => {
  const noop = () => {};
  const nodes = new Map(),
    labels = [];
  let source,
    position = 0,
    clock = 0;
  const ctx = new Proxy(
    {
      createImageData: () => ({ data: new Uint8Array(4) }),
      getImageData: () => ({ data: new Uint8Array(4) }),
      createLinearGradient: () => ({ addColorStop: noop }),
      createConicGradient: () => ({ addColorStop: noop }),
      fillText: (t) => labels.push(t),
    },
    { get: (target, key) => target[key] ?? noop },
  );
  function node() {
    return {
      dataset: {},
      style: { setProperty: noop },
      children: [],
      clientWidth: 1280,
      clientHeight: 720,
      offsetHeight: 2448,
      offsetWidth: 320,
      offsetLeft: 0,
      addEventListener: noop,
      setAttribute: noop,
      focus: noop,
      contains: () => false,
      classList: { toggle: noop, contains: () => false },
      querySelector: find,
      closest: () => null,
      append(el) {
        this.children.push(el);
      },
      replaceChildren(el) {
        this.children = [el];
      },
      getContext: (type) => (type === "2d" ? ctx : null),
      toDataURL: () => "data:image/png;base64,fixture",
      getBoundingClientRect: () => ({ top: -position }),
      click: noop,
    };
  }
  function find(selector) {
    if (!nodes.has(selector)) nodes.set(selector, node());
    return nodes.get(selector);
  }
  const parts = Array.from(
    readFileSync("index.html", "utf8").matchAll(
      /data-name="([^"]+)" data-color="([^"]+)"/g,
    ),
    ([, name, color]) => ({
      ...node(),
      dataset: { name, color },
      classList: { contains: (c) => c === "vinyl" && name === "Side B" },
    }),
  );
  const doc = {
    ...node(),
    documentElement: node(),
    fonts: { load: noop },
    createElement: node,
    createElementNS: node,
    querySelectorAll: (s) =>
      s === ".content"
        ? parts
        : s.startsWith("a[download]")
          ? [find("pdf")]
          : [],
  };
  find("#index-list").inert = true;
  class Audio {
    state = "running";
    get currentTime() {
      return clock;
    }
    createGain() {
      return {
        gain: { setValueAtTime: noop, linearRampToValueAtTime: noop },
        connect: noop,
      };
    }
    createBufferSource() {
      return (source = {
        connect: noop,
        disconnect: noop,
        stop: noop,
        start(when, offset) { this.when = when; this.offset = offset; },
      });
    }
    async close() {}
    async decodeAudioData(bytes) {
      if (!bytes.byteLength) throw new TypeError("Invalid data");
      const data = new Float32Array(24000 * 10);
      for (let i = 0; i < data.length; i += 12000) data.fill(0.7, i, i + 150);
      return { sampleRate: 24000, duration: 10, getChannelData: () => data };
    }
  }
  const pin = find(".pin"), moves = {}, frames = new Set();
  pin.getBoundingClientRect = () => ({top:0,left:0,width:1280,height:720});
  pin.addEventListener = (type,fn) => (moves[type] ??= []).push(fn);
  function point(type,x,y,pointerType="mouse") {
    for(const fn of moves[type]) fn({clientX:x,clientY:y,target:pin,isPrimary:true,pointerType});
    for(const callback of [...frames]) { frames.delete(callback); callback(16); }
  }
  const events = {};
  doc.addEventListener = (name,fn) => {events[name]=fn;};
  const host = {
    Math,
    document: doc,
    location: { protocol: "file:" },
    AudioContext: Audio,
    Image: node,
    addEventListener: (name,fn) => {events[name]=fn;},
    matchMedia: () => ({ matches: true, addEventListener: noop }),
    setInterval: noop,
    setTimeout: noop,
    clearTimeout: noop,
    requestAnimationFrame: (fn) => { frames.add(fn); return 1; },
    cancelAnimationFrame: noop,
    scrollTo: (_, y) => (position = y),
    console: { log: noop, warn: noop, error: noop },
  };
  host.window = host;
  runInNewContext(readFileSync("offline/portfolio.js", "utf8"), host);
  await new Promise((resolve) => setImmediate(resolve));
  assert.match(find("#local-time").textContent, /^\d{2}:\d{2}:\d{2}$/);
  assert.ok(find("#local-zone").textContent);
  assert.equal(find(".location").hidden, false);
  assert.equal(find(".lead-in").hidden, true, "reduced motion skips the opening record");
  const strip = find(".stage").children[0];
  assert.equal(strip.className, "fallback");
  assert.equal(strip.children.length, 6);
  assert.equal(find(".stage").children[1].className, "flat-pressing");
  assert.equal(find(".stage").children[1].style.opacity, 1);
  const arrow = key => events.keydown({ key, target:find(".stage"), preventDefault:noop });
  for(let i=0;i<20;i++){
    arrow("ArrowDown");
    assert.equal(find("#current").textContent,parts[i%6].dataset.name);
    assert.equal(find("#counter").textContent,String(i%6+1).padStart(2,"0"));
  }
  assert.equal(find("#record-home").hidden,true, "flat card strip has no center vinyl");
  const before = position;
  arrow("Enter");
  assert.equal(find("#section-name").textContent,parts[1].dataset.name);
  arrow("Escape");
  assert.equal(position,before);
  for(let i=18;i>=0;i--){
    arrow("ArrowUp");
    assert.equal(find("#current").textContent,parts[i%6].dataset.name);
  }
  arrow("ArrowUp");
  assert.equal(position,0);
  for(let lap=0;lap<6;lap++){
    for(let i=0;i<lap*6+3;i++) arrow("ArrowDown");
    find(".signature").onclick();
    assert.equal(position,0);
    assert.equal(find("#current").textContent,"About");
  }
  const portrait = find(".portrait");
  assert.equal(portrait.hidden,true);
  point("pointermove", 330, 350);
  assert.equal(portrait.hidden,true);
  point("pointermove", 880, 350);
  assert.equal(portrait.hidden,false);
  point("pointermove", 740, 610);
  assert.equal(portrait.hidden,true);
  point("pointerdown", 880, 350,"touch");
  assert.equal(portrait.hidden,false);
  point("pointerup", 880, 350,"touch");
  assert.equal(portrait.hidden,true);
  assert.ok(
    find("pdf").href.endsWith(
      readFileSync("public/Soham-Poddar-Resume.pdf").toString("base64"),
    ),
  );
  for (const [i, button] of strip.children.entries()) {
    button.onclick();
    assert.equal(find("#section-name").textContent, parts[i].dataset.name);
    if (i !== 5) find("#close").onclick();
  }
  const input = find("#song"),
    play = find("#start-round"),
    status = find("#deck-status");
  async function fixture(size) {
    input.files = [
      {
        name: "local-fixture.wav",
        size,
        arrayBuffer: async () => new ArrayBuffer(size),
      },
    ];
    await input.onchange();
  }
  await fixture(0);
  assert.match(status.textContent, /MP3/);
  await fixture(46 * 1024 * 1024);
  assert.match(status.textContent, /45 MB/);
  await fixture(1);
  assert.match(status.textContent, /Level ready/);
  await play.onclick();
  clock = 2.06;
  find("#lane3").onpointerdown({ button: 0, preventDefault: noop });
  assert.equal(find("#judgement").textContent, "Perfect");
  await play.onclick();
  assert.equal(play.textContent, "Resume");
  await play.onclick();
  source.onended();
  assert.equal(play.textContent, "Retry");
  assert.equal(find("#life-value").textContent, "0");
  assert.equal(find("#outcome").textContent, "Failed");
  assert.equal(find("#letter-grade").textContent, "D");
  assert.ok(labels.includes("FAILED"));
  assert.equal(find("#press").hidden,false);
  assert.match(find("#press").href,/^data:image\/png/);
  assert.match(readFileSync("index.html","utf8"),/<a id="press" download="Soham-Side-B.png"/);
  assert.ok(labels.includes("Guest pressing"));
  assert.ok(!labels.includes("local-fixture"));
  await play.onclick();
  assert.equal(find("#life-value").textContent, "100");
  assert.equal(find("#round-result").hidden, true);
  assert.equal(find("#press").hidden, true);
  find("#leave-song").onclick();
  // Simulate an extra quarter-second of Bluetooth buffering. This is
  // outside the scoring window and must also move the pause/resume cursor.
  find("#sync-offset").value = "250";
  find("#sync-apply").onclick();
  await play.onclick();
  clock = source.when + 2.25;
  find("#lane3").onpointerdown({button:0,preventDefault:noop});
  assert.equal(find("#judgement").textContent, "Perfect");
  await play.onclick();
  await play.onclick();
  assert.ok(Math.abs(source.offset - 2) < 1e-6);
  find("#leave-song").onclick();
  find("#original").onclick();
  assert.match(find("#track-title").textContent, /Jaipur/);
  find("#close").onclick();
  assert.equal(find("#track-title").textContent, "");
});
