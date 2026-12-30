import { useEffect, useMemo, useRef, useState } from "react";
import type { Field } from "./App";
import PdfPage from "./PdfPage";

type Spec = { label: string; section: string; type: string; options?: string[]; row?: number | string; rule?: string };
type Group = { group: string; forms: Record<string, { title: string; pdf: string; fields: Record<string, Spec> }> };
type Mark = { ok: boolean; note: string };
type Review = { marks: Record<string, Record<string, Mark>>; approved: Record<string, { time: string; current: boolean }> };
type Where = Record<string, Record<string, { page: number; box: [number, number, number, number] }[]>>;
const get = async <T,>(url: string): Promise<T> => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); };

export default function Schema() {
  const [groups, setGroups] = useState<Record<string, Group>>({});
  const [where, setWhere] = useState<Where>({});
  const [agree, setAgree] = useState<Record<string, Record<string, [number, number]>>>({});
  const [review, setReview] = useState<Review>({ marks: {}, approved: {} });
  const [form, setForm] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [active, setActive] = useState<string | null>(null);
  const [writing, setWriting] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const list = useRef<HTMLDivElement>(null);

  const forms = useMemo(() => Object.values(groups).flatMap((g) => Object.entries(g.forms).map(([id, f]) => ({ id, group: g.group, ...f }))), [groups]);
  const start = (id: string, w = where) => Math.min(...Object.values(w[id] ?? { x: [{ page: 1 }] }).map((b) => b[0].page));
  useEffect(() => {
    Promise.all([get<Record<string, Group>>("/api/specs"), get<Where>("/data/boxes.json"), get<Review>("/api/review")]).then(([g, w, r]) => {
      setGroups(g); setWhere(w); setReview(r); const first = Object.keys(Object.values(g).flatMap((x) => Object.keys(x.forms)).reduce((o, k) => ({ ...o, [k]: 1 }), {}))[0]; setForm(first); setPage(start(first, w));
    }).catch((e) => setError(e.message));
    get<typeof agree>("/answers/agree.json").then(setAgree, () => {});
  }, []);

  const f = forms.find((x) => x.id === form);
  const marks = review.marks[form] ?? {};
  const approved = review.approved[form];
  const wrong = Object.values(marks).filter((m) => !m.ok).length;
  const all = f ? Object.entries(f.fields) : [];
  const here = all.filter(([k]) => where[form]?.[k]?.some((b) => b.page === page));
  const left = here.filter(([k]) => !marks[k]);
  const boxes: [string, Field][] = here.flatMap(([k]) => where[form][k].filter((b) => b.page === page).map((b, i) => [`${k}|${i}`, { value: "x", kind: "text", page, box: b.box }] as [string, Field]));
  const missed = (k: string) => { const a = agree[form]?.[k]; return a && a[0] < a[1] ? a[1] - a[0] : 0; };

  const save = async (m: Record<string, Mark | null>, approve?: boolean) => {
    setError("");
    try {
      const r = await fetch("/api/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ form, marks: m, approve }) });
      if (!r.ok) throw new Error((await r.json()).error); setReview(await r.json()); setWriting(null); setNote("");
    } catch (e) { setError(`Not saved: ${(e as Error).message}. Is the server still running?`); }
  };
  const open = (id: string) => { setForm(id); setPage(start(id)); setWriting(null); };
  const point = (k: string | null) => { const key = k?.split("|")[0] ?? null; setActive(key); if (key && k) list.current?.querySelector(`[data-k="${key}"]`)?.scrollIntoView({ block: "nearest" }); };

  return (
    <main className="schema">
      <nav aria-label="Forms">
        <p className="hint">Is each field paired with the right box, and is its type right? Only you can tell.</p>
        {forms.length > 0 && <p className="count"><b>{forms.filter((x) => review.approved[x.id]?.current).length} of {forms.length}</b> forms approved</p>}
        {forms.map((x) => { const m = Object.values(review.marks[x.id] ?? {}); const ok = review.approved[x.id]; const bad = m.filter((v) => !v.ok).length; const n = Object.keys(x.fields).length;
          return <button key={x.id} aria-current={x.id === form} onClick={() => open(x.id)}><b>{x.title}</b><span>{x.group}</span>{ok?.current ? <i className="yes">✓ Approved</i> : <span>{ok ? "Schema changed, approve again" : `${m.length} of ${n} checked`}{bad ? `, ${bad} wrong` : ""}</span>}</button>; })}
      </nav>
      <section className="doc">
        <div className="bar"><h2>{f ? `Empty form: ${f.title}` : ""}</h2>
          <div className="pager"><button disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">‹</button><span>Page {page} of {pages}</span><button disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">›</button></div></div>
        {f && <PdfPage url={`/forms/${f.pdf}`} page={page} fields={boxes} active={active} hidden={false} onHover={point} onPages={setPages} />}
      </section>
      <aside aria-label="Fields" ref={list}>
        <div className="bar"><h2>Fields on this page</h2>{left.length > 0 && <button className="act" onClick={() => save(Object.fromEntries(left.map(([k]) => [k, { ok: true, note: "" }])))}>Approve these {left.length}</button>}</div>
        {f && <div className={`approve ${approved?.current ? "done" : ""}`}>
          {approved?.current ? <><p><b>✓ {f.title} is approved</b><br />{all.length} fields, {approved.time.replace("T", " at ")}</p><button className="act" onClick={() => save({}, false)}>Undo</button></>
            : <><p>{wrong ? `${wrong} ${wrong === 1 ? "field is" : "fields are"} marked wrong. Fix ${wrong === 1 ? "it" : "them"} before you approve the form.` : all.length === Object.keys(marks).length ? "Every field is checked." : `${all.length - Object.keys(marks).length} of ${all.length} fields not checked yet. Approving the form approves them too.`}</p>
              <button className="go" disabled={wrong > 0} onClick={() => save({}, true)}>Approve form</button></>}
        </div>}
        {error && <p className="error">{error}</p>}
        {here.length === 0 && f && <p className="hint">No fields on this page.</p>}
        {here.map(([k, s]) => { const m = marks[k];
          return <div key={k} data-k={k} className={`field ${active === k ? "active" : ""} ${m ? (m.ok ? "ok" : "bad") : ""}`} onMouseEnter={() => setActive(k)} onMouseLeave={() => setActive(null)}>
            <div className="what"><b>{k}</b><span>“{s.label}”{s.row !== undefined && `, ${s.row === "Total" ? "total row" : `row ${s.row}`}`}</span><span>{s.type}{s.options && `: ${s.options.join(" / ")}`}{s.rule && `. Rule: ${s.rule}`}</span>
              {missed(k) > 0 && <i>Look here: the reader missed it {missed(k)} times</i>}{m && !m.ok && <em>{m.note}</em>}</div>
            <div className="buttons"><button aria-pressed={!!m?.ok} onClick={() => save({ [k]: m?.ok ? null : { ok: true, note: "" } })}>{m?.ok ? "✓ Approved" : "Approve"}</button><button aria-pressed={m ? !m.ok : false} onClick={() => { setWriting(writing === k ? null : k); setNote(m?.note ?? ""); }}>Wrong</button></div>
            {writing === k && <form onSubmit={(e) => { e.preventDefault(); void save({ [k]: { ok: false, note: note.trim() } }); }}><input autoFocus value={note} onChange={(e) => setNote(e.target.value)} aria-label={`What is wrong with ${k}`} placeholder="What should it be?" /><button className="act" disabled={!note.trim()}>Save</button></form>}
          </div>; })}
      </aside>
    </main>
  );
}
