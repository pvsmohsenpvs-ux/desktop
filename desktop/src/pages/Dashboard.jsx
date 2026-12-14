import React from "react";
import { RefreshCw } from "lucide-react";
import { get, useLoad, fa, when, ACTIONS } from "../api.js";
import { Head, State } from "../ui.jsx";

const LEDGER = [
  ["members", "عضو فعال"], ["active_week", "فعال در هفتهٔ اخیر"], ["muted", "در سکوت"],
  ["banned", "بن‌شده"], ["assignments_open", "تکلیف باز"], ["orders_pending", "سفارش بررسی‌نشده"],
];

export default function Dashboard({ chat }) {
  const stats = useLoad(() => get(`/api/stats?chat_id=${chat.id}`), [chat.id]);
  const today = useLoad(() => get(`/api/schedule/today?chat_id=${chat.id}`), [chat.id]);
  const log = useLoad(() => get(`/api/audit?chat_id=${chat.id}&limit=6`), [chat.id]);
  const reload = () => { stats.reload(); today.reload(); log.reload(); };

  return (
    <>
      <Head title={chat.title || "گروه"} sub={today.data ? `${today.data.day} ${today.data.date}` : " "}>
        <button className="btn ghost" onClick={reload}><RefreshCw size={16} />به‌روزرسانی</button>
      </Head>

      <section className="bells" aria-label="برنامهٔ امروز">
        <h2>برنامهٔ امروز</h2>
        <State loading={today.loading} error={today.error} onRetry={today.reload}
          empty={today.data && !today.data.items.length && "امروز کلاسی ثبت نشده است."}>
          <ol className="bell-row">
            {today.data?.items.map((x, i) => (
              <li key={i} className="bell">
                <span className="bell-period">{x.period}</span>
                <strong>{x.title}</strong>
                <span className="muted">{x.time}</span>
                {(x.teacher || x.place) && <span className="muted">{[x.teacher, x.place].filter(Boolean).join(" · ")}</span>}
              </li>
            ))}
          </ol>
        </State>
      </section>

      <section className="ledger" aria-label="آمار گروه">
        <State loading={stats.loading} error={stats.error} onRetry={stats.reload}>
          {stats.data && LEDGER.map(([k, label]) => (
            <div key={k} className={k === "orders_pending" && stats.data[k] ? "cell alert" : "cell"}>
              <b>{fa(stats.data[k])}</b><span>{label}</span>
            </div>
          ))}
        </State>
      </section>

      <section className="panel">
        <h2>آخرین فعالیت‌ها</h2>
        <State loading={log.loading} error={log.error} onRetry={log.reload} empty={log.data && !log.data.length && "هنوز فعالیتی ثبت نشده است."}>
          <ul className="feed">
            {log.data?.map((r) => (
              <li key={r.id}><b>{ACTIONS[r.action] || r.action}</b>
                <span className="muted">{r.details || (r.target_id ? `کاربر ${r.target_id}` : "")}</span>
                <time className="muted">{when(r.at)}</time></li>
            ))}
          </ul>
        </State>
      </section>
    </>
  );
}
