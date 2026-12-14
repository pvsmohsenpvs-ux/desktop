const { app, BrowserWindow, ipcMain, safeStorage, nativeTheme } = require("electron");
const fs = require("fs");
const path = require("path");

const DEV = process.env.ELECTRON_DEV === "1";
const file = () => path.join(app.getPath("userData"), "settings.json");

function readSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(file(), "utf8"));
    let token = "";
    if (raw.token) {
      token = raw.enc && safeStorage.isEncryptionAvailable()
        ? safeStorage.decryptString(Buffer.from(raw.token, "base64"))
        : raw.token;
    }
    return { baseUrl: raw.baseUrl || "", token };
  } catch {
    return { baseUrl: "", token: "" };
  }
}

function writeSettings({ baseUrl, token }) {
  const enc = safeStorage.isEncryptionAvailable();
  const stored = token ? (enc ? safeStorage.encryptString(token).toString("base64") : token) : "";
  fs.writeFileSync(file(), JSON.stringify({ baseUrl, token: stored, enc }), { mode: 0o600 });
}

function normalizeUrl(u) {
  const url = new URL(String(u).trim());
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("آدرس باید با http یا https شروع شود");
  return url.origin;
}

ipcMain.handle("settings:get", () => {
  const s = readSettings();
  return { baseUrl: s.baseUrl, connected: Boolean(s.baseUrl && s.token) };
});

ipcMain.handle("settings:set", (_e, { baseUrl, token }) => {
  const url = normalizeUrl(baseUrl);
  writeSettings({ baseUrl: url, token: String(token || "").trim() });
  return { ok: true };
});

ipcMain.handle("settings:clear", () => {
  writeSettings({ baseUrl: readSettings().baseUrl, token: "" });
  return { ok: true };
});

// همهٔ درخواست‌ها از پروسهٔ اصلی می‌روند؛ توکن هیچ‌وقت به صفحه (renderer) نمی‌رسد
ipcMain.handle("api:request", async (_e, { method = "GET", path: p, body }) => {
  const { baseUrl, token } = readSettings();
  if (!baseUrl || !token) return { ok: false, status: 0, error: "هنوز به ربات وصل نشده‌اید" };
  if (typeof p !== "string" || !p.startsWith("/api/")) return { ok: false, status: 0, error: "مسیر نامعتبر" };
  try {
    const res = await fetch(baseUrl + p, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const detail = Array.isArray(data?.detail) ? data.detail.map((d) => d.msg).join("، ") : data?.detail;
      return { ok: false, status: res.status, error: detail || `خطای سرور (${res.status})` };
    }
    return { ok: true, status: res.status, data };
  } catch (e) {
    const timeout = e.name === "TimeoutError";
    return { ok: false, status: 0, error: timeout ? "سرور جواب نداد (۱۵ ثانیه)" : "اتصال به سرور برقرار نشد؛ آدرس و اینترنت را بررسی کنید" };
  }
});

ipcMain.handle("theme:get", () => (nativeTheme.shouldUseDarkColors ? "dark" : "light"));

function createWindow() {
  const win = new BrowserWindow({
    width: 1320, height: 840, minWidth: 1040, minHeight: 640,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#0F1626" : "#F3F5F7",
    autoHideMenuBar: true,
    title: "پنل ربات کلاس",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true, sandbox: true, nodeIntegration: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  if (DEV) win.loadURL("http://localhost:5173");
  else win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    const [w] = BrowserWindow.getAllWindows();
    if (w) { if (w.isMinimized()) w.restore(); w.focus(); }
  });
  app.whenReady().then(createWindow);
  app.on("window-all-closed", () => app.quit());
}
