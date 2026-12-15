import { readFile, writeFile } from "node:fs/promises";
import { projects } from "./feeds.mjs";

const fallback = JSON.parse(await readFile(new URL("./projects.snapshot.json", import.meta.url), "utf8"));
const fresh = await projects().catch(() => []);
const data = fallback.map(old => fresh.find(repo => repo.name === old.name) ?? old);
await writeFile(new URL("../dist/projects.json", import.meta.url), JSON.stringify(data));
console.log(`Project metadata: ${fresh.length} live, ${data.length} total`);
