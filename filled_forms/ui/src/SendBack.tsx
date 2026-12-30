import { useEffect, useState } from "react";
import type { Field } from "./App";
import PdfPage from "./PdfPage";

type Problem = { field: string; label: string; section: string; found: string; expected: string; swapped_with?: string };
type Todo = { split: string; id: string; title: string; problems: Problem[]; note: string };
type Result = { forms_with_mistakes: number; sent_back: number; mix_ups: number; found: number; good_forms: number; false_alarms: number };
type Where = Record<string, Record<string, { page: number; box: [number, number, number, number] }[]>>;
const get = async <T,>(url: string): Promise<T> => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); };

export default function SendBack() {
  const [todo, setTodo] = useState<Todo[]>([]);
  const [result, setResult] = useState<Record<string, Result>>({});
  const [where, setWhere] = useState<Where>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [at, setAt] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [active, setActive] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const t = todo[at];
  const form = t?.id.split("_").slice(2).join("_");
  const pageOf = (x: Todo, w: Where, k = x.problems[0].field) => w[x.id.split("_").slice(2).join("_")][k][0].page;

  useEffect(() => {
    Promise.all([get<Todo[]>("/sendback_notes.json"), get<Record<string, Result>>("/sendback.json"), get<Where>("/data/boxes.json"), get<{ id: string; name: string }[]>("/data/index.json")]).then(([a, b, c, d]) => {
      setWhere(c); setResult(b); setNames(Object.fromEntries(d.map((i) => [i.id, i.name]))); setTodo(a); if (a[0]) setPage(pageOf(a[0], c));
    }).catch((e) => setError(e.message));
  }, []);

  const boxes: [string, Field][] = t ? t.problems.flatMap((p) => where[form][p.field].filter((b) => b.page === page).map((b, i) => [`${p.field}|${i}`, { value: "x", kind: "text", page, box: b.box }] as [string, Field])) : [];
  const r = result.test;
  const copy = async () => { try { await navigator.clipboard.writeText(t.note); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { setError("Could not copy. Select the text instead."); } };

  return (
    <main className="schema">
      <nav aria-label="Forms to send back">
        <p className="hint">Forms with an answer in the wrong box, such as a phone number where a date should be.</p>
        {r && <p className="score"><b>{r.found} of {r.mix_ups}</b> mix-ups found on test, with <b>{r.false_alarms}</b> false alarms on {r.good_forms} good forms. These mix-ups were made by code, so real ones may be harder.</p>}
        {todo.map((x, i) => <button key={x.split + x.id} aria-current={i === at} onClick={() => { setAt(i); setPage(pageOf(x, where)); setActive(null); }}><b>{x.title}</b><span>{names[x.id]}, {x.problems.length} {x.problems.length === 1 ? "box" : "boxes"}{x.split.startsWith("dev") ? " (practice)" : ""}</span></button>)}
      </nav>
      <section className="doc">
        <div className="bar"><h2>{t ? `${t.title}: ${names[t.id]}` : ""}</h2><div className="pager"><button disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">‹</button><span>Page {page} of {pages}</span><button disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">›</button></div></div>
        {t && <PdfPage url={`/data/${t.split}/${t.id}.pdf`} page={page} fields={boxes} active={active} hidden={false} onHover={(k) => setActive(k?.split("|")[0] ?? null)} onPages={setPages} looks={Object.fromEntries(t.problems.map((p) => [p.field, "wrong"]))} />}
      </section>
      <aside aria-label="What is wrong">
        {error && <p className="error">{error}</p>}
        {t && <><h2>In the wrong box</h2>
          {t.problems.map((p) => <button key={p.field} className={`problem ${active === p.field ? "active" : ""}`} onMouseEnter={() => setActive(p.field)} onMouseLeave={() => setActive(null)} onClick={() => setPage(pageOf(t, where, p.field))}>
            <b>{p.label}</b><span>Says “{p.found}”, should be {/^[aeiou]/.test(p.expected) ? "an" : "a"} {p.expected === "money" ? "amount" : p.expected}</span>{p.swapped_with && <span>Looks swapped with “{t.problems.find((q) => q.field === p.swapped_with)?.label}”</span>}</button>)}
          <div className="bar letter"><h2>Note to the sender</h2><button className="go" onClick={copy}>{copied ? "Copied" : "Copy note"}</button></div>
          <pre>{t.note}</pre><p className="hint">Nothing is sent from here.</p></>}
      </aside>
    </main>
  );
}
