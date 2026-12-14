import { useCallback, useEffect, useState } from "react";

export async function call(method, path, body) {
  const r = await window.bot.request(method, path, body);
  if (!r.ok) throw Object.assign(new Error(r.error), { status: r.status });
  return r.data;
}
export const get = (p) => call("GET", p);
export const post = (p, b) => call("POST", p, b);
export const del = (p) => call("DELETE", p);

/** بارگذاری داده؛ با تغییر deps دوباره می‌خواند و reload دستی هم دارد */
export function useLoad(loader, deps) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const run = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      setState({ data: await loader(), error: null, loading: false });
    } catch (e) {
      setState({ data: null, error: e.message, loading: false });
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { run(); }, [run]);
  return { ...state, reload: run };
}

// ---------- قالب‌بندی ----------
const nf = new Intl.NumberFormat("fa-IR");
export const fa = (n) => nf.format(n ?? 0);
const df = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" });
export const when = (iso) => (iso ? df.format(new Date(iso)) : "—");

export function left(iso) {
  const ms = new Date(iso) - Date.now();
  if (ms <= 0) return "گذشته";
  const m = Math.floor(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (d) return `${fa(d)} روز و ${fa(h % 24)} ساعت`;
  if (h) return `${fa(h)} ساعت و ${fa(m % 60)} دقیقه`;
  return `${fa(Math.max(m, 1))} دقیقه`;
}

export const ACTIONS = {
  warn: "اخطار", auto_mute: "سکوت خودکار", auto_ban: "بن خودکار", mute: "سکوت", unmute: "رفع سکوت",
  ban: "بن", unban: "رفع بن", clear_warns: "پاک‌کردن اخطار", captcha_kick: "اخراج (کپچا)",
  assignment_add: "تکلیف جدید", assignment_del: "حذف تکلیف",
};
export const ROLES = { teacher: "استاد", assistant: "دستیار", student: "دانشجو" };
