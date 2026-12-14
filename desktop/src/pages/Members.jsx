import React, { useEffect, useState } from "react";
import { Search, AlertTriangle, VolumeX, Volume2, Ban, ShieldCheck, Eraser } from "lucide-react";
import { get, post, useLoad, fa, when, ROLES } from "../api.js";
import { Badge, Head, State, useDialog, useToast } from "../ui.jsx";

const MUTE_OPTIONS = [["15", "۱۵ دقیقه"], ["60", "۱ ساعت"], ["180", "۳ ساعت"], ["1440", "۱ روز"], ["10080", "۱ هفته"]];

export default function Members({ chat }) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [dialog, ask] = useDialog();
  useEffect(() => { const t = setTimeout(() => setDq(q), 300); return () => clearTimeout(t); }, [q]);
  const list = useLoad(() => get(`/api/members?chat_id=${chat.id}&q=${encodeURIComponent(dq)}`), [chat.id, dq]);

  const run = async (m, action, extra = {}) => {
    try {
      const r = await post("/api/members/action", { chat_id: chat.id, user_id: m.user_id, action, ...extra });
      toast(r.message);
      list.reload();
    } catch (e) { toast(e.message, "err"); }
  };

  const warn = async (m) => {
    const v = await ask({ title: `اخطار به ${m.name}`, confirm: "ثبت اخطار",
      fields: [{ name: "reason", label: "دلیل", placeholder: "مثلاً: ارسال پیام بی‌ربط" }] });
    if (v) run(m, "warn", { reason: v.reason });
  };
  const mute = async (m) => {
    const v = await ask({ title: `سکوت ${m.name}`, confirm: "سکوت کن", fields: [{ name: "minutes", label: "مدت", type: "select", default: "60", options: MUTE_OPTIONS }] });
    if (v) run(m, "mute", { minutes: Number(v.minutes) });
  };
  const ban = async (m) => {
    const v = await ask({ title: `بن ${m.name}`, danger: true, confirm: "بن کن",
      text: "کاربر از گروه حذف می‌شود و فقط ادمین می‌تواند بنش را بردارد.",
      fields: [{ name: "reason", label: "دلیل", placeholder: "اختیاری" }] });
    if (v) run(m, "ban", { reason: v.reason });
  };

  return (
    <>
      <Head title="اعضا" sub={`${fa(list.data?.length ?? 0)} نتیجه`}>
        <label className="search"><Search size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جستجوی نام یا یوزرنیم" aria-label="جستجو" /></label>
      </Head>
      <State loading={list.loading && !list.data} error={list.error} onRetry={list.reload} empty={list.data && !list.data.length && "عضوی پیدا نشد."}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>نام</th><th>نقش</th><th>پیام</th><th>اخطار</th><th>وضعیت</th><th>آخرین بازدید</th><th /></tr></thead>
            <tbody>
              {list.data?.map((m) => {
                const staff = m.role !== "student";
                return (
                  <tr key={m.user_id}>
                    <td><b>{m.name || m.user_id}</b>{m.username && <span className="muted ltr"> @{m.username}</span>}</td>
                    <td>{ROLES[m.role] || m.role}{m.title && <span className="muted"> · {m.title}</span>}</td>
                    <td>{fa(m.messages)}</td>
                    <td><span className="pips" aria-label={`${m.warns} اخطار`}>{[0, 1, 2].map((i) => <i key={i} className={i < m.warns ? "on" : ""} />)}</span></td>
                    <td>{m.banned ? <Badge tone="bad">بن‌شده</Badge> : m.muted ? <Badge tone="warn">در سکوت</Badge> : <Badge tone="good">فعال</Badge>}</td>
                    <td className="muted">{when(m.last_seen)}</td>
                    <td className="row-actions">
                      {!staff && <>
                        <button className="icon" title="اخطار" onClick={() => warn(m)}><AlertTriangle size={17} /></button>
                        {m.warns > 0 && <button className="icon" title="پاک‌کردن اخطارها" onClick={() => run(m, "clear_warns")}><Eraser size={17} /></button>}
                        {m.muted ? <button className="icon" title="رفع سکوت" onClick={() => run(m, "unmute")}><Volume2 size={17} /></button>
                          : <button className="icon" title="سکوت" onClick={() => mute(m)}><VolumeX size={17} /></button>}
                        {m.banned ? <button className="icon" title="رفع بن" onClick={() => run(m, "unban")}><ShieldCheck size={17} /></button>
                          : <button className="icon bad" title="بن" onClick={() => ban(m)}><Ban size={17} /></button>}
                      </>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </State>
      {dialog}
    </>
  );
}
