import {spawn, execFileSync} from "node:child_process";
import {existsSync} from "node:fs";
import {mkdir, mkdtemp, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {createServer} from "vite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const candidates = [process.env.CHROME_BIN,
  ...[process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA]
    .filter(Boolean).flatMap(base => [join(base, "Google/Chrome/Application/chrome.exe"), join(base, "Microsoft/Edge/Application/msedge.exe")]),
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
const executable = candidates.find(path => path && existsSync(path));
if (!executable) throw new Error("Chrome 또는 Edge가 필요합니다. CHROME_BIN에 실행 파일 경로를 지정하세요.");

let browser, profile, timer, settle, reject;
const result = new Promise((yes, no) => {settle = yes; reject = no;});
// 서버나 브라우저 시작 단계에서 실패하더라도 처리되지 않은 거부를 남기지 않습니다.
result.catch(() => {});
const server = await createServer({root, appType:"custom", resolve:{dedupe:["react", "react-dom"]},
  server:{host:"127.0.0.1", port:0, strictPort:false}});
server.middlewares.use(async (req, res, next) => {
  if (req.url === "/__ui-results" && req.method === "POST") {
    try {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 1_000_000) throw new Error("검증 결과 크기를 초과했습니다.");
      }
      const report = JSON.parse(body);
      res.end("ok");
      settle(report);
    } catch (error) {res.statusCode = 400; res.end("invalid report"); reject(error);}
    return;
  }
  if (!req.url?.startsWith("/__ui-check")) return next();
  try {
    const html = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MoodWave UI 검증</title></head><body><div id="root"></div><script type="module" src="/browser/history-toggle.jsx"></script></body></html>';
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(await server.transformIndexHtml(req.url, html));
  } catch (error) {next(error); reject(error);}
});

try {
  await server.listen();
  const port = server.httpServer.address().port;
  profile = await mkdtemp(join(tmpdir(), "moodwave-ui-"));
  browser = spawn(executable, ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check",
    "--disable-background-timer-throttling", "--disable-renderer-backgrounding", `--user-data-dir=${profile}`,
    `http://127.0.0.1:${port}/__ui-check`], {stdio:"ignore", windowsHide:true});
  browser.once("error", reject);
  browser.once("exit", code => reject(new Error(`검증 브라우저가 도중에 종료됐습니다 (${code})`)));
  timer = setTimeout(() => reject(new Error("브라우저 검증이 60초 안에 끝나지 않았습니다.")), 60_000);
  const report = await result;
  const directory = resolve(root, "../artifacts");
  await mkdir(directory, {recursive:true});
  await writeFile(join(directory, "ui-validation-history-toggle.json"), JSON.stringify(report, null, 2));
  if (report.error) throw new Error(report.error);
  if (!Number.isInteger(report.total) || report.total !== 88 || !Array.isArray(report.failed)) throw new Error("검증 결과 형식이 올바르지 않습니다.");
  for (const failure of report.failed) console.error(`${failure.viewport}px: ${failure.name}`);
  console.log(`날짜 토글 브라우저 검사: ${report.total}개 중 ${report.total-report.failed.length}개 통과`);
  if (report.failed.length) process.exitCode = 1;
} finally {
  clearTimeout(timer);
  if (browser?.pid && browser.exitCode === null) {
    if (process.platform === "win32") {
      try {execFileSync("taskkill.exe", ["/PID", String(browser.pid), "/T", "/F"], {stdio:"ignore", windowsHide:true});} catch {}
    } else {
      const exited = new Promise(done => browser.once("exit", done));
      browser.kill("SIGKILL");
      await exited;
    }
  }
  await server.close();
  // 직접 만든 고유 임시 프로필 경로만 정리합니다.
  if (profile && dirname(profile) === resolve(tmpdir()) && profile.startsWith(join(tmpdir(), "moodwave-ui-"))) {
    await rm(profile, {recursive:true, force:true, maxRetries:3, retryDelay:150});
  }
}
