import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
};

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || "/").split("?")[0];
      const safeRel = path.posix.normalize(reqPath).replace(/^\/+/, "");
      let filePath = path.join(rootDir, safeRel);

      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(rootDir, "index.html");
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    });

    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

function launchChromium(chromiumPath, profileDir) {
  const args = [
    "--headless=new",
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu-sandbox",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--disable-background-networking",
    "--no-first-run",
    "--no-default-browser-check",
    "--mute-audio",
    "--window-size=1024,1024",
    "--remote-debugging-address=127.0.0.1",
    "--remote-debugging-port=0",
    `--user-data-dir=${profileDir}`,
    "about:blank",
  ];

  const proc = spawn(chromiumPath, args, { stdio: ["ignore", "pipe", "pipe"] });

  const portPromise = new Promise((resolve, reject) => {
    let stderrBuf = "";
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for Chromium DevTools port. stderr:\n${stderrBuf}`));
    }, 30_000);

    proc.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      stderrBuf += text;
      const match = stderrBuf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });

    proc.on("exit", (code, signal) => {
      clearTimeout(timer);
      reject(
        new Error(
          `Chromium exited prematurely (code=${code}, signal=${signal}). stderr:\n${stderrBuf}`,
        ),
      );
    });

    proc.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  return { proc, portPromise };
}

async function connectCdp(debugPort) {
  let wsUrl = null;
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const targets = await res.json();
      const pageTarget = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (pageTarget) {
        wsUrl = pageTarget.webSocketDebuggerUrl;
        break;
      }
      const created = await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, {
        method: "PUT",
      });
      if (created.ok) {
        const target = await created.json();
        if (target.webSocketDebuggerUrl) {
          wsUrl = target.webSocketDebuggerUrl;
          break;
        }
      }
    } catch {
      // Retry until DevTools HTTP endpoint is ready
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  if (!wsUrl) {
    throw new Error("Failed to obtain Chromium DevTools WebSocket URL");
  }

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", (e) => reject(new Error(`WebSocket error: ${e.message || e}`)), {
      once: true,
    });
  });

  let nextId = 1;
  const pending = new Map();

  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) {
        reject(new Error(`CDP error (${msg.error.code}): ${msg.error.message}`));
      } else {
        resolve(msg.result);
      }
    } else if (msg.method === "Runtime.exceptionThrown") {
      const details = msg.params?.exceptionDetails;
      console.error("[page exception]", details?.text, details?.exception?.description || "");
    } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
      const args = (msg.params.args || []).map((a) => a.value ?? a.description ?? "").join(" ");
      console.error("[page console.error]", args);
    }
  });

  function send(method, params = {}) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  return { ws, send };
}

async function main() {
  const [, , playgroundArg, outputArg] = process.argv;
  if (!playgroundArg || !outputArg) {
    console.error("Usage: node scripts/render-icon.mjs <playgroundDir> <outputPngPath>");
    process.exit(1);
  }

  const playgroundDir = path.resolve(playgroundArg);
  const outputPngPath = path.resolve(outputArg);
  const chromiumPath = process.env.CHROMIUM_PATH || "chromium";
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "kgtkr-chrome-"));

  let server;
  let proc;
  let ws;

  try {
    const started = await startStaticServer(playgroundDir);
    server = started.server;

    const launched = launchChromium(chromiumPath, profileDir);
    proc = launched.proc;
    const debugPort = await launched.portPromise;

    const cdp = await connectCdp(debugPort);
    ws = cdp.ws;
    const { send } = cdp;

    await send("Page.enable");
    await send("Runtime.enable");
    await send("Page.navigate", { url: `http://127.0.0.1:${started.port}/icon` });

    const deadline = Date.now() + 60_000;
    let ready = false;
    while (Date.now() < deadline) {
      const res = await send("Runtime.evaluate", {
        expression: 'document.querySelector("canvas")?.dataset?.iconReady === "true"',
        returnByValue: true,
      });
      if (res?.result?.value === true) {
        ready = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 100));
    }

    if (!ready) {
      throw new Error("Timed out waiting for icon canvas data-icon-ready='true'");
    }

    const captureRes = await send("Runtime.evaluate", {
      expression: `new Promise((resolve, reject) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            const canvas = document.querySelector("canvas");
            if (!canvas) {
              reject(new Error("Canvas element not found"));
              return;
            }
            resolve(canvas.toDataURL("image/png"));
          });
        });
      })`,
      awaitPromise: true,
      returnByValue: true,
    });

    const dataUrl = captureRes?.result?.value;
    if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/png;base64,")) {
      throw new Error(`Unexpected canvas data URL: ${String(dataUrl).slice(0, 64)}`);
    }

    const pngBuffer = Buffer.from(dataUrl.slice("data:image/png;base64,".length), "base64");
    if (pngBuffer.length < 8 || !pngBuffer.subarray(0, 8).equals(PNG_MAGIC)) {
      throw new Error("Rendered output failed PNG magic header verification");
    }

    fs.mkdirSync(path.dirname(outputPngPath), { recursive: true });
    fs.writeFileSync(outputPngPath, pngBuffer);
    console.log(`Rendered ${outputPngPath} (${pngBuffer.length} bytes)`);
  } finally {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.close();
    }
    if (proc && !proc.killed) {
      proc.kill("SIGTERM");
      await new Promise((r) => {
        const killTimer = setTimeout(() => {
          try {
            proc.kill("SIGKILL");
          } catch {
            // ignore
          }
          r();
        }, 2000);
        proc.once("exit", () => {
          clearTimeout(killTimer);
          r();
        });
      });
    }
    if (server) {
      await new Promise((r) => server.close(r));
    }
    fs.rmSync(profileDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
