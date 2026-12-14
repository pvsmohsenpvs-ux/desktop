import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { get, post, del, useLoad, when, left } from "../api.js";
import { Badge, Head, State, useDialog, useToast } from "../ui.jsx";

export default function Assignments({ chat }) {
  const toast = useToast();
  const [dialog, ask] = useDialog();
  const [form, setForm] = useState({ title: "", due: "", announce: true });
  const [busy, setBusy] = useState(false);
  const list = useLoad(() => get(`/api/assignments?chat_id=${chat.id}`), [chat.id]);

  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await post("/api/assignments", { chat_id: chat.id, ...form });
      toast(r.announced ? "تکلیف ثبت و در گروه اعلام شد" : "تکلیف ثبت شد");
      setForm({ title: "", due: "", announce: true });
      list.reload();
    } catch (err) { toast(err.message, "err"); } finally { setBusy(false); }
  };

  const remove = async (a) => {
    const ok = await ask({ title: "حذف تکلیف", danger: true, confirm: "حذف", text: `«${a.title}» برای همیشه حذف می‌شود.` });
    if (!ok) return;
    try { await del(`/api/assignments/${a.id}`); toast("تکلیف حذف شد"); list.reload(); }
    catch (err) { toast(err.message, "err"); }
  };

  return (
    <>
      <Head title="تکالیف" sub="مهلت‌ها به وقت تهران و تاریخ شمسی است" />
      <form className="inline-form" onSubmit={add}>
        <label className="field grow"><span>عنوان تکلیف</span>
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required minLength={2} maxLength={200} /></label>
        <label className="field"><span>مهلت تحویل</span>
          <input dir="ltr" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} placeholder="1405/10/05 18:00" required /></label>
        <label className="check"><input type="checkbox" checked={form.announce} onChange={(e) => setForm({ ...form, announce: e.target.checked })} />اعلام در گروه</label>
        <button className="btn primary" disabled={busy}><Plus size={18} />افزودن</button>
      </form>

      <State loading={list.loading && !list.data} error={list.error} onRetry={list.reload} empty={list.data && !list.data.length && "هنوز تکلیفی ثبت نشده. از فرم بالا اولین تکلیف را اضافه کنید."}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>عنوان</th><th>مهلت</th><th>وضعیت</th><th /></tr></thead>
            <tbody>
              {list.data?.map((a) => (
                <tr key={a.id}>
                  <td><b>{a.title}</b></td><td>{when(a.due_at)}</td>
                  <td>{a.open ? <Badge tone="good">{left(a.due_at)} مانده</Badge> : <Badge>پایان‌یافته</Badge>}</td>
                  <td className="row-actions"><button className="icon bad" title="حذف" onClick={() => remove(a)}><Trash2 size={17} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </State>
      {dialog}
    </>
  );
}
