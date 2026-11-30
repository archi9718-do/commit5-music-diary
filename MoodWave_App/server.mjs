import {createServer} from "node:http";
import {request as httpRequest} from "node:http";
import {request as httpsRequest} from "node:https";
import {readFile} from "node:fs/promises";
import {spawn} from "node:child_process";

const backend = new URL(process.env.MOODWAVE_BACKEND_URL || "http://127.0.0.1:8000");
if (!["http:", "https:"].includes(backend.protocol)) throw new Error("HTTP(S) backend required");
const files = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/app.css", ["app.css", "text/css; charset=utf-8"]],
]);

const server = createServer(async (req, res) => {
  const incoming = new URL(req.url, "http://localhost");
  if (incoming.pathname.startsWith("/api/") || incoming.pathname === "/health") {
    const url = new URL(backend);
    url.pathname = incoming.pathname;
    url.search = incoming.search;
    const send = url.protocol === "https:" ? httpsRequest : httpRequest;
    const upstream = send(url, {method:req.method, headers:{...req.headers,host:url.host}}, reply => {
      res.writeHead(reply.statusCode, reply.headers);
      reply.pipe(res);
    });
    upstream.setTimeout(120000, () => upstream.destroy());
    upstream.on("error", () => {
      if (res.headersSent) { res.destroy(); return; }
      res.writeHead(502, {"Content-Type":"application/json; charset=utf-8"});
      res.end(JSON.stringify({detail:"MoodWave 백엔드에 연결할 수 없어요. 서버가 실행 중인지 확인해 주세요."}));
    });
    req.on("aborted", () => upstream.destroy());
    res.on("close", () => { if (!res.writableEnded) upstream.destroy(); });
    req.pipe(upstream);
    return;
  }
  const file = files.get(incoming.pathname);
  if (!file || req.method !== "GET") { res.writeHead(404).end(); return; }
  try {
    const bytes = await readFile(new URL("./public/" + file[0],import.meta.url));
    res.writeHead(200, {"Content-Type":file[1],"X-Content-Type-Options":"nosniff"}).end(bytes);
  } catch {
    res.writeHead(500).end();
  }
});

server.listen(Number(process.env.MOODWAVE_PORT || 5173),"127.0.0.1",() => {
  const address = "http://127.0.0.1:" + server.address().port;
  console.log("MoodWave " + address);
  if (process.argv.includes("--open") && process.platform === "win32") {
    const browser = spawn("rundll32.exe",["url.dll,FileProtocolHandler",address],{stdio:"ignore",windowsHide:true});
    browser.on("error", () => {});
  }
});
