import React, { useEffect, useState } from "react";
import { LayoutDashboard, Users, ClipboardList, ShoppingBag, ScrollText, Moon, Sun, Unplug, Plug } from "lucide-react";
import { get, useLoad, fa } from "./api.js";
import { ToastHost, useToast } from "./ui.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Members from "./pages/Members.jsx";
import Assignments from "./pages/Assignments.jsx";
import Orders from "./pages/Orders.jsx";
import Audit from "./pages/Audit.jsx";

const PAGES = [
  { id: "dash", label: "داشبورد", icon: LayoutDashboard, view: Dashboard },
  { id: "members", label: "اعضا", icon: Users, view: Members },
  { id: "tasks", label: "تکالیف", icon: ClipboardList, view: Assignments },
  { id: "orders", label: "سفارش‌ها", icon: ShoppingBag, view: Orders },
  { id: "audit", label: "گزارش فعالیت", icon: ScrollText, view: Audit },
];

function useTheme() {
  const [theme, setTheme] = useState(localStorage.getItem("theme") || "");
  useEffect(() => {
    if (theme) { document.documentElement.dataset.theme = theme; localStorage.setItem("theme", theme); }
    else window.bot.systemTheme().then(setTheme);
  }, [theme]);
  return [theme, () => setTheme(theme === "dark" ? "light" : "dark")];
}

function Connect({ onDone, initialUrl }) {
  const toast = useToast();
  const [url, setUrl] = useState(initialUrl || "");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const insecure = /^http:\/\//i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(url);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await window.bot.saveSettings(url, token);
      const r = await window.bot.request("GET", "/api/ping");
      if (!r.ok) throw new Error(r.status === 401 ? "توکن نادرست است" : r.error);
      toast(`به ربات @${r.data.bot} وصل شدید`);
      onDone();
    } catch (err) {
      await window.bot.disconnect();
      toast(err.message, "err");
    } finally { setBusy(false); }
  };

  return (
    <main className="connect">
      <form onSubmit={submit} className="connect-card">
        <div className="mark" aria-hidden="true">ک</div>
        <h1>اتصال به ربات</h1>
        <p className="muted">آدرس سرویس ربات و توکن <code>API_TOKEN</code> را وارد کنید. توکن فقط روی همین دستگاه و رمزنگاری‌شده نگه داشته می‌شود.</p>
        <label className="field"><span>آدرس سرور</span>
          <input dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://classbot.up.railway.app" required /></label>
        {insecure && <p className="warn">این آدرس HTTPS نیست؛ توکن بدون رمزنگاری در شبکه می‌رود.</p>}
        <label className="field"><span>توکن</span>
          <input dir="ltr" type="password" value={token} onChange={(e) => setToken(e.target.value)} required minLength={24} /></label>
        <button className="btn primary wide" disabled={busy}><Plug size={18} />{busy ? "در حال اتصال…" : "اتصال"}</button>
      </form>
    </main>
  );
}

function Shell({ onDisconnect, theme, toggleTheme }) {
  const [page, setPage] = useState("dash");
  const chats = useLoad(() => get("/api/chats"), []);
  const [chatId, setChatId] = useState(Number(localStorage.getItem("chat")) || null);
  const list = chats.data || [];
  const chat = list.find((c) => c.id === chatId) || list[0];
  useEffect(() => { if (chat) localStorage.setItem("chat", chat.id); }, [chat]);
  const View = PAGES.find((p) => p.id === page).view;

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand"><span className="mark sm" aria-hidden="true">ک</span><b>ربات کلاس</b></div>
        <label className="chat-pick"><span>گروه</span>
          <select value={chat?.id ?? ""} onChange={(e) => setChatId(Number(e.target.value))} disabled={!list.length}>
            {list.map((c) => <option key={c.id} value={c.id}>{c.title || c.id} ({fa(c.members)})</option>)}
          </select>
        </label>
        <nav>
          {PAGES.map(({ id, label, icon: Icon }) => (
            <button key={id} className={page === id ? "nav on" : "nav"} onClick={() => setPage(id)}
              aria-current={page === id ? "page" : undefined}><Icon size={18} />{label}</button>
          ))}
        </nav>
        <div className="side-foot">
          <button className="nav" onClick={toggleTheme}>{theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}{theme === "dark" ? "حالت روشن" : "حالت تاریک"}</button>
          <button className="nav" onClick={onDisconnect}><Unplug size={18} />قطع اتصال</button>
        </div>
      </aside>
      <main className="content">
        {chats.error ? <div className="state err"><p>{chats.error}</p><button className="btn ghost" onClick={chats.reload}>تلاش دوباره</button></div>
          : !chat && !chats.loading ? <div className="state">هنوز گروهی ثبت نشده است. ربات را به گروه اضافه کنید و در گروه <code>/sync</code> بزنید.</div>
          : chat && <View key={`${page}-${chat.id}`} chat={chat} />}
      </main>
    </div>
  );
}

export default function App() {
  const [st, setSt] = useState(null);
  const refresh = () => window.bot.getSettings().then(setSt);
  useEffect(() => { refresh(); }, []);
  const [theme, toggleTheme] = useTheme();
  if (!st) return null;
  return (
    <ToastHost>
      {st.connected
        ? <Shell theme={theme} toggleTheme={toggleTheme} onDisconnect={async () => { await window.bot.disconnect(); refresh(); }} />
        : <Connect initialUrl={st.baseUrl} onDone={refresh} />}
    </ToastHost>
  );
}
