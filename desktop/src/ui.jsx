import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

// ---------- اعلان ----------
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastHost({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((text, kind = "ok") => {
    const id = Math.random();
    setItems((l) => [...l, { id, text, kind }]);
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.kind === "ok" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- پنجرهٔ تأیید / فرم ----------
/** const [dialog, ask] = useDialog();  const v = await ask({title, fields, confirm, danger}) → مقادیر یا null */
export function useDialog() {
  const [cfg, setCfg] = useState(null);
  const resolver = useRef(null);
  const ask = useCallback((c) => new Promise((res) => { resolver.current = res; setCfg(c); }), []);
  const close = (v) => { resolver.current?.(v); setCfg(null); };
  return [cfg && <Dialog cfg={cfg} onClose={close} />, ask];
}

function Dialog({ cfg, onClose }) {
  const [vals, setVals] = useState(() => Object.fromEntries((cfg.fields || []).map((f) => [f.name, f.default ?? ""])));
  useEffect(() => {
    const h = (e) => e.key === "Escape" && onClose(null);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []); // eslint-disable-line
  const submit = (e) => { e.preventDefault(); onClose(vals); };
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose(null)}>
      <form className="dialog" onSubmit={submit} role="dialog" aria-modal="true" aria-label={cfg.title}>
        <header><h3>{cfg.title}</h3><button type="button" className="icon" onClick={() => onClose(null)} aria-label="بستن"><X size={18} /></button></header>
        {cfg.text && <p className="muted">{cfg.text}</p>}
        {(cfg.fields || []).map((f, i) => (
          <label key={f.name} className="field">
            <span>{f.label}</span>
            {f.type === "select" ? (
              <select value={vals[f.name]} onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })}>
                {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            ) : (
              <input autoFocus={i === 0} value={vals[f.name]} placeholder={f.placeholder}
                onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })} />
            )}
          </label>
        ))}
        <footer>
          <button type="button" className="btn ghost" onClick={() => onClose(null)}>انصراف</button>
          <button type="submit" className={`btn ${cfg.danger ? "danger" : "primary"}`} autoFocus={!(cfg.fields || []).length}>{cfg.confirm || "تأیید"}</button>
        </footer>
      </form>
    </div>
  );
}

// ---------- اجزای کوچک ----------
export const Badge = ({ tone = "neutral", children }) => <span className={`badge ${tone}`}>{children}</span>;

export function State({ loading, error, empty, onRetry, children }) {
  if (loading) return <div className="state"><div className="spinner" />در حال دریافت…</div>;
  if (error) return (
    <div className="state err">
      <p>{error}</p>
      {onRetry && <button className="btn ghost" onClick={onRetry}>تلاش دوباره</button>}
    </div>
  );
  if (empty) return <div className="state">{empty}</div>;
  return children;
}

export const Head = ({ title, sub, children }) => (
  <div className="head">
    <div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
    <div className="head-actions">{children}</div>
  </div>
);
