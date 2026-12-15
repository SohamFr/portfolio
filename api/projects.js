import { feeds } from "../server/feeds.mjs";

const serve = feeds();
export default function handler(req, res) {
  return serve({ method: req.method, url: "/api/projects" }, res);
}
