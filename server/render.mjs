import { createServer } from "node:http";
import { feeds } from "./feeds.mjs";

const serve = feeds();
const server = createServer((req, res) => {
  if (req.url === "/health" || req.url === "/") {
    res.writeHead(200, {"Content-Type":"text/plain; charset=utf-8"});
    return res.end("Portfolio project feed\n");
  }
  serve(req, res, () => res.writeHead(404).end()).catch(() => {
    if (!res.headersSent) res.writeHead(503);
    res.end();
  });
});
server.listen(Number(process.env.PORT || 10000), "0.0.0.0");
