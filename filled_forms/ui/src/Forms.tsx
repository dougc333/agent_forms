import { useEffect, useMemo, useState } from "react";
import PdfPage from "./PdfPage";

import type { Field } from "./App";

type Split = "dev_typed" | "dev_messy" | "dev_errors" | "dev_hand" | "test_typed" | "test_messy" | "test_errors" | "test_hand";
const NAMES: Record<string, string> = { typed: "Typed", messy: "Messy", errors: "Wrong boxes", hand: "Handwriting" };
const SPLITS = ["dev_typed", "dev_messy", "dev_errors", "dev_hand", "test_typed", "test_messy", "test_errors", "test_hand"] as const;
type Score = { pdfs: number; printed: number; read_right: number; invented: number; precision: number; recall: number; f1: number };
type Item = { id: string; split: Split; form: string; title: string; person: string; name: string; age: number; country: string; tags: string[]; filled: number; boxes: number };
type Case = { id: string; left_empty_on_purpose: string[]; fields: Record<string, Field> };

const TAGS: Record<string, string> = { minor: "under 18", missing: "answers missing", hospital: "hospital stay", other_insurance: "other insurance", reimbursed: "partly paid back", not_medical: "not medical", relative_ill: "relative is ill", date_error: "returns before leaving" };
const words = (s: string) => { const t = s.replace(/_/g, " "); return t[0].toUpperCase() + t.slice(1); };
const bare = (s: string | null | undefined) => (s ?? "").replace(/[^a-z0-9]/gi, "").toLowerCase();
const label = (k: string) => { const p = k.split("."); return p.length === 3 ? `Row ${p[1]}: ${words(p[2]).toLowerCase()}` : words(p[1]); };
const get = async <T,>(url: string): Promise<T> => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); };

export default function Forms() {
  const [items, setItems] = useState<Item[]>([]);
  const [split, setSplit] = useState<Split>("dev_messy");
  const [person, setPerson] = useState("dev_01");
  const [form, setForm] = useState("trip_cancellation");
  const [page, setPage] = useState(1);
  const first = (f: string) => ({ uhc_medical: 2, treasury_payment: 3, newyork_proxy: 7 })[f] ?? 1;      // where their boxes start
  const [pages, setPages] = useState(1);
  const [data, setData] = useState<Case | null>(null);
  const [read, setRead] = useState<{ id: string; answers: Record<string, string | null> } | null>(null);
  const [scores, setScores] = useState<Record<string, Score>>({});
  const [active, setActive] = useState<string | null>(null);
  const [showEmpty, setShowEmpty] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { get<Item[]>("/data/index.json").then(setItems, (e) => setError(e.message)); get<Record<string, Score>>("/answers/scores.json").then(setScores, () => {}); }, []);
  const item = items.find((i) => i.person === person && i.form === form);
  const hidden = split.startsWith("test") && !unlocked;
  useEffect(() => {
    setData(null); setRead(null); setActive(null);
    if (!item) return;
    let live = true;
    get<Case>(`/data/${item.split}/${item.id}.json`).then((d) => live && setData(d), (e) => live && setError(e.message));
    get<Record<string, string | null>>(`/answers/${item.split}/${item.id}.json`).then((answers) => live && setRead({ id: item.id, answers }), () => {});
    return () => { live = false; };
  }, [item?.id]);

  const people = useMemo(() => items.filter((i) => i.split === split && i.form === form), [items, split, form]);
  const forms = useMemo(() => [...new Map(items.filter((i) => i.split === split).map((i) => [i.form, i.title]))], [items, split]);
  const mine = items.filter((i) => i.split === split);
  const all = data && data.id === item?.id ? Object.entries(data.fields) : [];
  const here = all.filter(([, f]) => f.page === page);
  const rows = here.filter(([, f]) => showEmpty || f.value !== null);
  const sections = [...new Set(rows.map(([k]) => k.split(".")[0]))];
  const off = (k: string, f: Field) => read?.id === item?.id && !!read && (f.one_box_per_letter ? bare(read.answers[k]) !== bare(f.value) : (read.answers[k] ?? null) !== f.value);
  const wrong = all.filter(([k, f]) => off(k, f)).length;
  const choose = (s: Split) => { setSplit(s); setPerson(s.startsWith("dev") ? "dev_01" : "test_01"); setForm("trip_cancellation"); setPage(1); setUnlocked(false); };

  return (
    <>
      <div className="sets">
        <div className="tabs" role="tablist">
          {SPLITS.map((s) => <button key={s} role="tab" aria-selected={split === s} onClick={() => choose(s)}>
            {NAMES[s.split("_")[1]]}, {s.startsWith("dev") ? "practice" : "test"} <small>{items.filter((i) => i.split === s).length} PDFs</small>
          </button>)}
        </div>
      </div>
      {error && <p className="error">Could not load the data: {error}</p>}
      <main>
        <nav aria-label="People">
          <p className="hint">{split.startsWith("dev") ? "Practice: use these to improve the reader." : "Test: only for the final check, never to improve the reader."} {mine.reduce((a, i) => a + i.filled, 0).toLocaleString()} answers.</p>
          {scores[split] && <p className="score"><b>{((100 * scores[split].read_right) / scores[split].printed).toFixed(1)}%</b> read right by the free reader, {scores[split].invented} invented. Schema F1 {(100 * scores[split].f1).toFixed(1)}%</p>}
          {people.map((p) => <button key={p.person} aria-current={p.person === person} onClick={() => { setPerson(p.person); setPage(first(form)); setUnlocked(false); }}>
            <b>{p.name}</b><span>{p.age}, {p.country}</span>
            {p.tags.map((t) => <i key={t}>{TAGS[t] ?? t}</i>)}
          </button>)}
        </nav>
        <section className="doc">
          <div className="bar">
            <div className="tabs small">{forms.map(([f, t]) => <button key={f} aria-selected={f === form} onClick={() => { setForm(f); setPage(first(f)); setUnlocked(false); }}>{t}</button>)}</div>
            <div className="pager"><button disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">‹</button><span>Page {page} of {pages}</span><button disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">›</button></div>
          </div>
          {item && <PdfPage url={`/data/${item.split}/${item.id}.pdf`} page={page} fields={here} active={active} hidden={hidden} onHover={setActive} onPages={setPages} />}
        </section>
        <aside aria-label="Answers">
          <div className="bar"><h2>Right answers</h2><label><input type="checkbox" checked={showEmpty} onChange={(e) => setShowEmpty(e.target.checked)} /> Show empty boxes</label></div>
          {hidden ? <div className="locked"><p>Hidden, so nobody tunes on them by accident.</p><button onClick={() => setUnlocked(true)}>Show for this form</button></div> : <>
            {read?.id === item?.id && all.length > 0 && <p className={wrong ? "note" : "good"}>{wrong ? `The free reader got ${wrong} of ${all.length} boxes wrong on this PDF.` : `The free reader got all ${all.length} boxes right on this PDF.`}</p>}
            {data && data.left_empty_on_purpose.length > 0 && <p className="note">Left empty on purpose: {data.left_empty_on_purpose.map((k) => k.split(".").map((x) => x.replace(/_/g, " ")).join(" ")).join(", ")}</p>}
            {sections.map((s) => <div key={s} className="group"><h3>{words(s)}</h3>
              {rows.filter(([k]) => k.startsWith(s + ".")).map(([k, f]) => <div key={k} className={`row ${active === k ? "active" : ""}`} onMouseEnter={() => setActive(k)} onMouseLeave={() => setActive(null)}>
                <span>{label(k)}</span><b className={f.value === null ? "none" : ""}>{f.value ?? "empty"}{off(k, f) && <em>Reader: {read!.answers[k] ?? "nothing"}</em>}</b></div>)}
            </div>)}
            {all.length > 0 && rows.length === 0 && <p className="hint">No answers on this page.</p>}
          </>}
        </aside>
      </main>
    </>
  );
}
