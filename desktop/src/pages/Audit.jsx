import React from "react";
import { RefreshCw } from "lucide-react";
import { get, useLoad, when, ACTIONS } from "../api.js";
import { Head, State } from "../ui.jsx";

export default function Audit({ chat }) {
  const list = useLoad(() => get(`/api/audit?chat_id=${chat.id}&limit=200`), [chat.id]);
  return (
    <>
      <Head title="گزارش فعالیت" sub="۲۰۰ رویداد آخر؛ شامل کارهای ربات و این پنل">
        <button className="btn ghost" onClick={list.reload}><RefreshCw size={16} />به‌روزرسانی</button>
      </Head>
      <State loading={list.loading && !list.data} error={list.error} onRetry={list.reload} empty={list.data && !list.data.length && "هنوز رویدادی ثبت نشده است."}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>زمان</th><th>اقدام</th><th>انجام‌دهنده</th><th>کاربر</th><th>جزئیات</th></tr></thead>
            <tbody>
              {list.data?.map((r) => (
                <tr key={r.id}>
                  <td className="muted">{when(r.at)}</td><td><b>{ACTIONS[r.action] || r.action}</b></td>
                  <td>{r.actor || "—"}</td><td className="muted ltr">{r.target_id ?? "—"}</td><td className="muted">{r.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </State>
    </>
  );
}
