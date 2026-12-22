const { app, BrowserWindow, Menu, shell, ipcMain, dialog } = require("electron");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { createCatalogStore } = require("./storage.js");

const APP_ROOT = path.join(__dirname, "app");
const LOCAL_PORT = 33757;
const WEBSITE = "https://yozee.xyz/";
const CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'";
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

const routes = new Map([
  ["/", "tools/index.html"],
  ["/tools", "tools/index.html"],
  ["/tools/", "tools/index.html"],
  ["/tools/index.html", "tools/index.html"],
  ["/tools/preflight", "tools/preflight.html"],
  ["/tools/export", "tools/export.html"],
  ["/tools/listing", "tools/listing.html"],
  ["/tools/catalog", "tools/catalog.html"],
  ["/tools/video", "tools/video.html"],
  ["/tools/sizechart", "tools/sizechart.html"],
  ["/tools/tools.css", "tools/tools.css"],
  ["/tools/export.css", "tools/export.css"],
  ["/tools/preflight.js", "tools/preflight.js"],
  ["/tools/export.js", "tools/export.js"],
  ["/tools/listing.js", "tools/listing.js"],
  ["/tools/catalog.js", "tools/catalog.js"],
  ["/tools/video.js", "tools/video.js"],
  ["/tools/sizechart.js", "tools/sizechart.js"],
  ["/checks.js", "checks.js"],
  ["/catalog.js", "tools/catalog.js"],
  ["/yz.svg", "yz.svg"],
  ["/favicon.ico", "yz.svg"],
]);
const toolPlatforms = new Set(["shopee", "lazada", "tiktok-shop", "amazon", "ozon"]);

function resolveFile(urlPath) {
  let pathname = decodeURIComponent(urlPath.split("?")[0]);
  if (pathname.length > 1 && pathname.endsWith("/")) pathname = pathname.slice(0, -1);
  let rel = routes.get(pathname);
  if (!rel) {
    const preflight = /^\/tools\/preflight\/([a-z-]+)$/.exec(pathname);
    if (preflight && toolPlatforms.has(preflight[1])) rel = "tools/preflight.html";
    const listing = /^\/tools\/listing\/([a-z-]+)$/.exec(pathname);
    if (listing && toolPlatforms.has(listing[1])) rel = "tools/listing.html";
  }
  if (!rel) return null;
  const full = path.resolve(APP_ROOT, rel);
  if (!full.startsWith(APP_ROOT + path.sep) || !fs.existsSync(full)) return null;
  return full;
}

/* Product library persistence: always userData/product-library.json, independent of page origin. */
let catalogStore = null;

function getCatalogStore() {
  if (!catalogStore) {
    catalogStore = createCatalogStore(path.join(app.getPath("userData"), "product-library.json"));
  }
  return catalogStore;
}

ipcMain.on("yozee:catalog-load", (event) => {
  event.returnValue = getCatalogStore().load();
});

ipcMain.on("yozee:catalog-save", (event, payload) => {
  try {
    getCatalogStore().save(payload);
    event.returnValue = { ok: true };
  } catch (err) {
    event.returnValue = { ok: false, error: err?.message || "保存商品库失败" };
  }
});

function startLocalServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = req.url || "/";
      const pathname = url.split("?")[0];
      if (req.method === "POST" && pathname === "/api/events") {
        req.resume();
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
        return res.end(JSON.stringify({ ok: true, local: true }));
      }
      if (!["GET", "HEAD"].includes(req.method || "GET")) {
        res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("Method not allowed");
      }
      if (pathname === "/" || pathname === "/tools") {
        res.writeHead(302, { Location: "/tools/" });
        return res.end();
      }
      if (
        pathname === "/tools/preflight/" ||
        pathname === "/tools/export/" ||
        pathname === "/tools/listing/" ||
        pathname === "/tools/catalog/" ||
        pathname === "/tools/video/" ||
        pathname === "/tools/sizechart/"
      ) {
        res.writeHead(302, { Location: pathname.slice(0, -1) });
        return res.end();
      }
      const file = resolveFile(pathname);
      if (!file) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("Not found");
      }
      const ext = path.extname(file).toLowerCase();
      const contentType = MIME[ext] || "application/octet-stream";
      const stat = fs.statSync(file);
      res.writeHead(200, {
        "Content-Type": contentType,
        "Content-Length": String(stat.size),
        "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600",
        "Content-Security-Policy": CSP,
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      });
      if (req.method === "HEAD") return res.end();
      fs.createReadStream(file).pipe(res);
    });
    server.once("error", (err) => {
      if (err?.code === "EADDRINUSE") {
        reject(
          new Error(
            `本地端口 ${LOCAL_PORT} 已被其他程序占用，无法启动 YoZee Tools。请关闭占用该端口的程序后重试。`,
          ),
        );
      } else {
        reject(err);
      }
    });
    server.listen(LOCAL_PORT, "127.0.0.1", () => resolve(server));
  });
}

let localServer = null;
let mainWindow = null;

async function createWindow() {
  localServer = await startLocalServer();
  const origin = `http://127.0.0.1:${LOCAL_PORT}`;
  Menu.setApplicationMenu(null);
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: "#f5f7fc",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(origin)) return { action: "allow" };
    shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith(origin + "/")) {
      const target = new URL(url);
      if (target.pathname === "/") {
        event.preventDefault();
        shell.openExternal(WEBSITE);
      }
      return;
    }
    event.preventDefault();
    shell.openExternal(url);
  });
  await mainWindow.loadURL(`${origin}/tools/`);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app
    .whenReady()
    .then(createWindow)
    .catch((err) => {
      dialog.showErrorBox("YoZee Tools 启动失败", err?.message || String(err));
      app.quit();
    });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow().catch(console.error);
  });

  app.on("before-quit", () => {
    try {
      localServer?.close();
    } catch {}
  });
}
