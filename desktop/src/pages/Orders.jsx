import React from "react";
import { RefreshCw } from "lucide-react";
import { get, useLoad, fa, when } from "../api.js";
import { Badge, Head, State } from "../ui.jsx";

const status = (o) => o.delivered ? <Badge tone="good">تحویل داده شد</Badge>
  : o.acked ? <Badge tone="info">در حال آماده‌سازی</Badge> : <Badge tone="warn">در انتظار بررسی</Badge>;

export default function Orders() {
  const list = useLoad(() => get("/api/orders"), []);
  return (
    <>
      <Head title="سفارش‌ها" sub="ارسال کانفیگ هنوز از داخل ربات در تلگرام انجام می‌شود">
        <button className="btn ghost" onClick={list.reload}><RefreshCw size={16} />به‌روزرسانی</button>
      </Head>
      <State loading={list.loading && !list.data} error={list.error} onRetry={list.reload} empty={list.data && !list.data.length && "هنوز سفارشی ثبت نشده است."}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>#</th><th>اسم کانفیگ</th><th>حجم</th><th>سکه</th><th>خریدار</th><th>گروه</th><th>زمان</th><th>وضعیت</th></tr></thead>
            <tbody>
              {list.data?.map((o) => (
                <tr key={o.id}>
                  <td>{fa(o.id)}</td><td><b>{o.name || "—"}</b></td><td>{fa(o.gb)} گیگ</td><td>{fa(o.coins)}</td>
                  <td>{o.user}{o.username && <span className="muted ltr"> @{o.username}</span>}</td>
                  <td className="muted">{o.chat}</td><td className="muted">{when(o.created_at)}</td><td>{status(o)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </State>
    </>
  );
}
