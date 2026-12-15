// Interpolate in local wall-clock time, including across midnight. These
// are art-directed light cues, not guesses about location or sunrise.
const cues = [
  // hour, RGB of the key light, grain strength, angle
  [0,  139, 159, 211, 1.19, -.42],
  [5,  167, 161, 215, 1.13, -.38],
  [7,  255, 183, 139,  .96, -.29],
  [12, 213, 229, 255,  .80,  .04],
  [16, 255, 210, 157,  .92,  .28],
  [18, 255, 135,  90, 1.06,  .41],
  [21, 189, 142, 192, 1.14,  .12],
  [24, 139, 159, 211, 1.19, -.42]
];
export function lighting(date) {
  const hour = date.getHours() + date.getMinutes() / 60;
  const i = cues.findIndex(row => row[0] > hour);
  const a = cues[i - 1], b = cues[i];
  const x = (hour - a[0]) / (b[0] - a[0]);
  const [,r,g,bChannel,grain,angle] = a.map((n,j) => n + (b[j]-n)*x*x*(3-2*x));
  return { rgb: [r,g,bChannel].map(Math.round), grain, angle };
}

// Two damped stages let the spot coast through abrupt pointer movements.
// Tighten during a fast sweep, then gradually resolve the pixels at rest.
export function spotlight(x, y, reduced) {
  return { x, y, leadX:x, leadY:y, size:reduced ? 1 : .28 };
}
export function followSpot(spot, x, y, dt, reduced, scale = 1) {
  if (reduced) return Object.assign(spot, spotlight(x,y,true), { size: scale });
  const decay = Math.exp(-14*dt);
  for (const axis of ["X","Y"]) {
    const goal = axis === "X" ? x : y, pos = axis.toLowerCase();
    const lead = "lead" + axis;
    const delta = spot[lead] - goal;
    spot[pos] = goal + (spot[pos] - goal + delta*14*dt)*decay;
    spot[lead] = goal + delta*decay;
  }
  const distance = Math.hypot(x-spot.x,y-spot.y);
  const size = scale * (1 - .33 * Math.min(1, distance * 6));
  spot.size += (size - spot.size) * (1 - Math.exp(-dt*(size < spot.size ? 10 : 4)));
  return spot;
}

async function load(path) {
  const response = await fetch(path, { credentials:"omit", referrerPolicy:"no-referrer",
    mode:"same-origin", cache:"no-store", signal:AbortSignal.timeout(13000) });
  if (!response.ok || !response.headers.get("content-type")?.startsWith("application/json")) throw Error();
  return response.json();
}
export function projectFeed() {
  if (!["http:", "https:"].includes(location.protocol)) return () => {};
  const cards = [...document.querySelectorAll(".release")];
  function display(repos) {
    if (!repos.length) throw Error("No project updates");
    for (const card of cards) {
      const source = card.querySelector(".release-heading a");
      const repo = repos.find(r => source.href === "https://github.com/SohamFr/" + r.name);
      if (!repo) { card.querySelector(".repo-info")?.remove(); continue; }
      const line = card.querySelector(".repo-info") || document.createElement("div");
      line.className = "repo-info";
      const date = new Date(repo.pushed).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"});
      const facts = [repo.languages.slice(0,2).join(" / "), repo.archived ? "Archived" : "Pushed " + date];
      if (repo.stars) facts.push("★ " + repo.stars);
      line.textContent = facts.filter(Boolean).join("  ·  ");
      line.title = "GitHub · " + repo.languages.join(", ") + " · Last push " + date;
      if (!line.parentElement) card.append(line);
    }
  }
  let initial = true;
  async function refreshProjects() {
    // On static hosting a six-item snapshot is available even during
    // a cold start. A same-origin rewrite serves the live feed.
    if (initial && location.hostname.endsWith(".onrender.com")) {
      initial = false;
      try { display(await load("/projects.json")); } catch { /* keep the cards */ }
    }
    display(await load("/api/projects"));
  }
  let active = false, pending = false, timer, next = 0;
  async function schedule() {
    clearTimeout(timer);
    if (!active || pending || document.hidden) return;
    if (Date.now() >= next) {
      pending = true;
      try {
        await refreshProjects();
        next = Date.now() + 1200000;
      } catch {
        // Static hosting, offline or timed out. Keep the curated card intact.
        next = Date.now() + 120000;
      } finally { pending = false; }
    }
    if (active && !document.hidden) timer = setTimeout(schedule, Math.max(1, next - Date.now()));
  }
  document.addEventListener("visibilitychange", schedule);
  return open => { active = open; schedule(); };
}
