const names = ["Viraasat", "Atlas", "Penguins-data-cleaning", "Aegis", "Skill-Tree", "TrustAnchor"];
export async function projects(request = fetch) {
  const get = async path => {
    const response = await request("https://api.github.com/" + path, {
      headers: { "User-Agent": "SohamFr-Portfolio", Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(5500), redirect: "error"
    });
    if (!response.ok) {
      const err = new Error("GitHub unavailable");
      err.wait = Math.max(60, Number(response.headers.get("retry-after")) || 0) * 1000;
      throw err;
    }
    return response.json();
  };
  const repos = await get("users/SohamFr/repos?type=owner&sort=pushed&per_page=100");
  const data = await Promise.all(names.map(async name => {
    const repo = repos.find(r => !r.private && r.full_name?.toLowerCase() === "sohamfr/" + name.toLowerCase());
    if (!repo) return;
    let languages = repo.language ? [repo.language] : [];
    try {
      const bytes = await get("repos/SohamFr/" + name + "/languages");
      languages = Object.keys(bytes).sort((a,b) => bytes[b] - bytes[a]).slice(0,3);
    } catch { /* The primary language is also available on the repository. */ }
    return { name, pushed: repo.pushed_at, languages, stars: repo.stargazers_count, archived: !!repo.archived };
  }));
  return data.filter(Boolean);
}

// Share in-flight requests and respect rate limits across all visitors.
export function cached(load, duration, fallback) {
  let value, until = 0, pending;
  return async () => {
    if (Date.now() < until) return value;
    pending ??= load().then(next => {
      value = next;
      until = Date.now() + duration;
    }).catch(err => {
      value = fallback(value);
      until = Date.now() + (err.wait || 60000);
    }).finally(() => { pending = null; });
    await pending;
    return value;
  };
}

export function feeds(request = fetch) {
  const github = cached(() => projects(request), 20 * 60000, last => last || []);
  return async (req, res, next) => {
    // Reserved for a future owner-authorized Spotify feed. No browser OAuth.
    if (req.url === "/api/listening") return res.writeHead(204, {"Cache-Control":"no-store"}).end();
    if (req.url !== "/api/projects") return next();
    if (req.method !== "GET") return res.writeHead(405).end();
    const data = await github();
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Cache-Control": "no-store"
    });
    res.end(JSON.stringify(data));
  };
}
