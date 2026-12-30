import { useEffect, useMemo, useState } from "react";
import type { Field } from "./App";
import PdfPage from "./PdfPage";

type Score = { printed: number; f1: number };
type Line = { pdfs: number; scores: Score[]; ceiling: number };
type Track = { steps: { name: string; idea: string }[]; sets: Record<string, Line>; forms: Record<string, Record<string, Line>> };
type Summary = Record<"typed" | "hand", Track>;
type Item = { id: string; split: string; style: string; form: string; title: string; name: string; font: string };
type Case = { fields: Record<string, Field> };
type Cell = [string, string | null];
type Try = { n: number; track?: string; change: string; read_right: number; printed: number; invented: number; f1?: number; kept: boolean | null; why_not?: string[]; final?: boolean };
type Where = Record<string, Record<string, { page: number; box: [number, number, number, number] }[]>>;
type Series = { key: string; name: string; cls: string; line: Line };

const WORD: Record<string, string> = { right: "Right", wrong: "Wrong", missed: "Missed", invented: "Invented" };
const ICON: Record<string, string> = { right: "✓", wrong: "✕", missed: "–", invented: "!" };
const STYLE: Record<string, string> = { typed: "Typed", messy: "Messy", errors: "Wrong boxes", hand: "Handwriting" };
const say = (x: number) => (x === 1 ? "100%" : `${Math.min(100 * x, 99.9).toFixed(1)}%`);
const get = async <T,>(url: string): Promise<T> => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); };

/** One learning graph: a line per set, the baseline (first step) and the ceiling */
function Graph({ steps, series, small, onPick, label }: { steps: { name: string; idea: string }[]; series: Series[]; small?: boolean; onPick?: (i: number) => void; label: string }) {
  const [over, setOver] = useState<number | null>(null);
  const [W, H, L, R, T, B] = small ? [300, 170, 46, 60, 12, 14] : [940, 350, 50, 190, 16, 46];
  const n = steps.length; const main = series[0].line; const base = main.scores[0].f1; const top = main.ceiling;
  const lowest = Math.min(...series.flatMap((s) => s.line.scores.map((c) => c.f1))); const low = small ? 0 : Math.max(0, Math.floor(lowest * 10 - .5) / 10);
  const x = (i: number) => L + 10 + (i / Math.max(n - 1, 1)) * (W - L - R - 10); const y = (v: number) => T + ((1 - v) / (1 - low)) * (H - T - B);
  // keep labels at the right side from covering each other
  const marks = [{ v: top, t: small ? "" : `Ceiling ${say(top)}`, c: "" }, ...series.map((s) => ({ v: s.line.scores[n - 1].f1, t: small ? (s === series[0] ? say(s.line.scores[n - 1].f1) : "") : `${s.name.split(":")[0]} ${say(s.line.scores[n - 1].f1)}`, c: s.cls })), { v: base, t: small ? "" : `Baseline ${say(base)}`, c: "" }].filter((m) => m.t).sort((a, b) => b.v - a.v);
  let last = -99; const placed = marks.map((m) => { const p = Math.max(y(m.v) + 4, last + 15); last = p; return { ...m, p }; });
  return <div className={small ? "mini" : "plot"}>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}. Baseline ${say(base)}, now ${say(main.scores[n - 1].f1)}, ceiling ${say(top)}.`}>
      {(small ? [0, .5, 1] : [low, low + (1 - low) / 2, 1]).map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 6} y={y(v) + 4} textAnchor="end">{Math.round(100 * v)}%</text></g>)}
      <line x1={L} x2={W - R} y1={y(top)} y2={y(top)} className="ceiling" /><line x1={L} x2={W - R} y1={y(base)} y2={y(base)} className="baseline" />
      {over !== null && <line x1={x(over)} x2={x(over)} y1={T} y2={H - B} className="cursor" />}
      {series.slice().reverse().map((s) => <g key={s.key}><polyline points={s.line.scores.map((c, i) => `${x(i)},${y(c.f1)}`).join(" ")} className={`line ${s.cls}`} />{over !== null && <circle cx={x(over)} cy={y(s.line.scores[over].f1)} r="5" className={`dot ${s.cls}`} />}</g>)}
      {placed.map((m) => <text key={m.t} x={W - R + 8} y={m.p} className="end">{m.t}</text>)}
      {!small && steps.map((s, i) => <text key={i} x={x(i)} y={H - B + 20} textAnchor="middle">{s.name}</text>)}
      {steps.map((s, i) => { const w = (W - L - R) / n; return <rect key={i} x={x(i) - w / 2} y={T} width={w} height={H - T} fill="transparent" onMouseEnter={() => setOver(i)} onMouseLeave={() => setOver(null)} onClick={() => onPick?.(i)} />; })}
    </svg>
    {over !== null && <div className="tip" style={{ left: `${(x(over) / W) * 100}%`, transform: `translateX(${over > n / 2 ? "calc(-100% - 12px)" : "12px"})` }}><b>{steps[over].name}</b>{!small && <p>{steps[over].idea}</p>}
      <table><tbody>{series.map((s) => <tr key={s.key}><td><svg width="12" height="8"><line x1="0" x2="12" y1="4" y2="4" className={`line ${s.cls}`} /></svg> {s.name.split(":")[0]}</td><td className="num">{say(s.line.scores[over].f1)}</td></tr>)}<tr><td>Ceiling</td><td className="num">{say(top)}</td></tr></tbody></table></div>}
  </div>;
}

const Legend = ({ series }: { series: Series[] }) => <p className="legend top">{series.map((s) => <span key={s.key}><svg width="22" height="10"><line x1="1" x2="21" y1="5" y2="5" className={`line ${s.cls}`} /></svg> {s.name}</span>)}<span><svg width="22" height="10"><line x1="0" x2="22" y1="5" y2="5" className="ceiling" /></svg> Ceiling</span><span><svg width="22" height="10"><line x1="0" x2="22" y1="5" y2="5" className="baseline" /></svg> Baseline</span></p>;

export default function Learning() {
  const [sum, setSum] = useState<Summary | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [where, setWhere] = useState<Where>({});
  const [log, setLog] = useState<Try[]>([]);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [split, setSplit] = useState("test_messy");
  const [id, setId] = useState("test_02_uhc_medical");
  const [data, setData] = useState<{ key: string; c: Case; r: Record<string, Cell[]> } | null>(null);
  const [page, setPage] = useState(2);
  const [pages, setPages] = useState(1);
  const [active, setActive] = useState<string | null>(null);
  const [error, setError] = useState(""); const [hands, setHands] = useState<Record<string, { pdfs: number; f1: number }>>({});

  useEffect(() => {
    Promise.all([get<Summary>("/replay/summary.json"), get<Item[]>("/data/index.json"), get<Where>("/data/boxes.json")]).then(([s, i, w]) => { setItems(i); setWhere(w); setSum(s); }).catch((e) => setError(e.message));
    get<Record<string, Record<string, { pdfs: number; f1: number }>>>("/answers/hands.json").then((h) => setHands(h.test_hand ?? {}), () => {});
    fetch("/EXPERIMENTS.jsonl").then((r) => r.text()).then((t) => setLog(t.split("\n").filter(Boolean).map((l) => JSON.parse(l))), () => {});
  }, []);
  const item = items.find((i) => i.id === id && i.split === split);
  const track = split.endsWith("hand") ? "hand" : "typed";
  useEffect(() => {
    if (!item) return;
    let live = true;
    Promise.all([get<Case>(`/data/${split}/${id}.json`), get<Record<string, (Cell | 0)[]>>(`/replay/${split}/${id}.json`)]).then(([c, r]) => {
      if (live) setData({ key: split + id, c, r: Object.fromEntries(Object.entries(r).map(([k, v]) => { let last = v[0] as Cell; return [k, v.map((q) => (last = q === 0 ? last : q))]; })) });
    }, (e) => live && setError(e.message));
    return () => { live = false; };
  }, [id, split, items.length]);
  const steps = sum?.[track].steps ?? []; const n = steps.length; const now = Math.min(step, Math.max(n - 1, 0));
  useEffect(() => {
    if (!playing) return;
    if (now >= n - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setStep(now + 1), 1300); return () => clearTimeout(t);
  }, [playing, now, n]);

  const titles = useMemo(() => Object.fromEntries(items.map((i) => [i.form, i.title])), [items]);
  const firstPage = (f: string) => Math.min(...Object.values(where[f] ?? { x: [{ page: 1 }] }).map((b) => b[0].page));
  const go = (s: string, form: string, person?: string) => {
    const list = items.filter((i) => i.split === s && i.form === form); const next = list.find((i) => i.id === person) ?? list[0]; if (!next) return;
    if (form !== item?.form) setPage(firstPage(form)); setSplit(s); setId(next.id); setPlaying(false); setStep(0);
  };
  const show = (s: string, form: string) => { go(s, form); setTimeout(() => document.getElementById("trajectory")?.scrollIntoView({ behavior: "smooth" }), 50); };

  const ready = data?.key === split + id ? data : null; const state = (k: string, s: number) => ready!.r[k][s]; const keys = ready ? Object.keys(ready.r) : [];
  const count = (w: string) => keys.filter((k) => state(k, now)[0] === w).length; const good = (s: string) => s === "right" || s === "empty";
  const fixed = now ? keys.filter((k) => good(state(k, now)[0]) && !good(state(k, now - 1)[0])) : []; const broke = now ? keys.filter((k) => !good(state(k, now)[0]) && good(state(k, now - 1)[0])) : [];
  const onPage = keys.filter((k) => where[item!.form]?.[k]?.some((b) => b.page === page)); const shown = onPage.filter((k) => state(k, now)[0] !== "empty");
  const boxes = ready ? onPage.flatMap((k) => where[item!.form][k].filter((b) => b.page === page).map((b, i) => [`${k}|${i}`, { value: "x", kind: "text", page, box: b.box }] as [string, Field])) : [];

  const line = (t: "typed" | "hand", s: string, name: string, cls: string): Series => ({ key: s, name, cls, line: sum![t].sets[s] });
  const typed = sum ? [line("typed", "test_messy", "Messy test: new people and fonts", "s1"), line("typed", "dev_messy", "Messy practice", "s2"), line("typed", "test_typed", "Clean typed test", "s3")] : [];
  const hand = sum ? [line("hand", "test_hand", "Test: new people and handwritings", "s1"), line("hand", "dev_hand", "Practice", "s2")] : [];
  const end = (l: Line) => l.scores[l.scores.length - 1].f1;
  const below = sum ? (["typed", "hand"] as const).flatMap((t) => (t === "typed" ? ["test_messy", "test_typed", "test_errors"] : ["test_hand"]).flatMap((s) => Object.entries(sum[t].forms[s]).filter(([f, l]) => end(l) < 1 || end(sum[t].forms[s.replace("test", "dev")][f]) < 1).map(([f, l]) => ({ t, s, f, l, d: sum[t].forms[s.replace("test", "dev")][f] })))) : [];
  const minis = (t: "typed" | "hand") => below.filter((b) => b.t === t).sort((a, b) => end(a.l) - end(b.l));
  const Minis = ({ t }: { t: "typed" | "hand" }) => <div className="minis">{minis(t).map((b) => { const series: Series[] = [{ key: "t", name: "Test", cls: "s1", line: b.l }, { key: "d", name: "Practice", cls: "s2", line: b.d }];
    return <button key={b.s + b.f} onClick={() => show(b.s, b.f)}><b>{titles[b.f]}</b><small>{t === "typed" && `${STYLE[b.s.split("_")[1]]}. `}Test {say(end(b.l))}{t === "hand" ? `, ceiling ${say(b.l.ceiling)}` : `, practice ${say(end(b.d))}`}</small><Graph steps={sum![t].steps} series={series} small label={titles[b.f]} /></button>; })}</div>;
  const old = log.filter((t) => !t.track); const recent = log.filter((t) => t.track);
  const rows = (list: Try[]) => <table><thead><tr><th className="num">Try</th><th>What changed</th><th className="num">Schema F1</th><th className="num">Right</th><th className="num">Invented</th><th>Result</th></tr></thead><tbody>{list.map((t) => <tr key={t.n}><td className="num">{t.n}</td><td>{t.change}{t.why_not && <small>{t.why_not.join("; ").replace(/_/g, " ")}</small>}</td><td className="num">{t.f1 === undefined ? "" : say(t.f1)}</td><td className="num">{t.read_right.toLocaleString()}<small>of {t.printed.toLocaleString()}</small></td><td className="num">{t.invented}</td><td><span className={`tag ${t.final ? "final" : t.kept ? "yes" : "no"}`}>{t.final ? "Final check" : t.kept ? "✓ Kept" : "✕ Rejected"}</span></td></tr>)}</tbody></table>;

  return (
    <div className="climb learning">
      {error && <p className="error">Could not load the page: {error}</p>}
      {sum && <>
        <section><h2>Typed forms</h2>
          <p className="hint">All 13 forms, with approved boxes. Messy means other fonts, text that runs out of its box, and untidy ticks. The ceiling is 100%, because every answer can be read.</p>
          <div className="card"><Legend series={typed} /><Graph steps={sum.typed.steps} series={typed} label="Typed forms: schema F1 after each step" /></div>
          {minis("typed").length > 0 && <><h3 className="sub">Forms that are not at 100% yet</h3><Minis t="typed" /></>}
        </section>
        <section><h2>Handwriting</h2>
          <p className="hint">The ceiling is what this free OCR model reads when the same writing is on white paper, without a form. The reader is {end(sum.hand.sets.test_hand) >= sum.hand.sets.test_hand.ceiling - .01 ? "at that ceiling, so more rules won’t help. A better OCR model would." : "still below it."}</p>
          <div className="card"><Legend series={hand} /><Graph steps={sum.hand.steps} series={hand} label="Handwriting: schema F1 after each step" /></div>
          {Object.keys(hands).length > 0 && <><h3 className="sub">Every handwriting in the test, the hardest first</h3>
            <div className="card hands">{Object.entries(hands).sort((a, b) => a[1].f1 - b[1].f1).map(([h, v]) => { const i = items.find((x) => x.split === "test_hand" && x.font === h); return <button key={h} onClick={() => { if (i) { go("test_hand", i.form, i.id); setTimeout(() => document.getElementById("trajectory")?.scrollIntoView({ behavior: "smooth" }), 50); } }}><span>{h.replace(/-/g, " ")}</span><i><b style={{ width: `${100 * v.f1}%` }} /></i><em>{say(v.f1)}</em></button>; })}</div></>}
          <h3 className="sub">Every form in handwriting, the hardest first</h3><Minis t="hand" />
        </section>
        <p className="note-f1 hint">Every graph shows <b>schema F1</b>: each field of the approved schema counts as right or wrong. It joins two things: how much of what the reader wrote down is right, and how much of what is printed it read right. One wrong letter makes a whole answer wrong. The lines, baseline and ceiling are for the set named first; hover to see the rest.</p>
      </>}

      {sum && item && <section className="wide" id="trajectory"><h2>Trajectory of one form</h2>
        <div className="pick">
          <label>Set <select value={split} onChange={(e) => go(e.target.value, item.form)}>{[...new Set(items.map((i) => i.split))].sort().reverse().map((s) => <option key={s} value={s}>{STYLE[s.split("_")[1]]}, {s.startsWith("dev") ? "practice" : "test"}</option>)}</select></label>
          <label>Form <select value={item.form} onChange={(e) => go(split, e.target.value)}>{Object.entries(titles).map(([f, t]) => <option key={f} value={f}>{t}</option>)}</select></label>
          <label>Person <select value={id} onChange={(e) => go(split, item.form, e.target.value)}>{items.filter((i) => i.split === split && i.form === item.form).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        </div>
        <div className="steps" role="group" aria-label="Steps"><button className="go" onClick={() => { if (playing) setPlaying(false); else { if (now >= n - 1) setStep(0); setPlaying(true); } }}>{playing ? "Pause" : "Play"}</button>
          {steps.map((s, i) => <button key={i} aria-pressed={i === now} onClick={() => { setPlaying(false); setStep(i); }}>{s.name}</button>)}</div>
        <p className="idea"><b>{steps[now].idea}.</b> {ready && <>{count("right")} right, {count("wrong")} wrong, {count("missed")} missed, {count("invented")} invented.{now > 0 && (fixed.length + broke.length ? ` This step fixed ${fixed.length} and broke ${broke.length}.` : " This step changed nothing here.")}</>}</p>
        <div className="traj"><div>
            <div className="bar"><p className="legend">{["right", "wrong", "missed", "invented"].map((s) => <span key={s}><i className={`key ${s}`} /> {WORD[s]}</span>)}</p>
              <div className="pager"><button disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">‹</button><span>Page {page} of {pages}</span><button disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">›</button></div></div>
            <PdfPage url={`/data/${split}/${id}.pdf`} page={page} fields={boxes} active={active} hidden={false} onHover={(k) => setActive(k?.split("|")[0] ?? null)} onPages={setPages} looks={ready ? Object.fromEntries(keys.map((k) => [k, state(k, now)[0]])) : {}} />
          </div><div className="list" aria-label="Answers at this step">
            {shown.map((k) => { const [s, v] = state(k, now); const f = ready!.c.fields[k];
              return <div key={k} className={`ans ${s} ${active === k ? "active" : ""}`} onMouseEnter={() => setActive(k)} onMouseLeave={() => setActive(null)}><span className="mark" title={WORD[s]}>{ICON[s]}</span><div><small>{k.replace(/[._]/g, " ")}{fixed.includes(k) && <em className="up">fixed now</em>}{broke.includes(k) && <em className="down">broken now</em>}</small>{s === "right" ? f.value : <>{v ?? "nothing"}<small>should be: {f.value ?? "empty"}</small></>}</div></div>; })}
            {ready && shown.length === 0 && <p className="hint">Nothing to read on this page.</p>}
          </div></div>
      </section>}

      <section><h2>The ledger</h2>
        <p className="hint">Append-only, one change per try. A script decides on the practice sets: a higher schema F1, and no set worse than before.</p>
        {rows(recent)}
        <details><summary>Before the approved boxes: tries 1 to {old.length}, when the reader still had to guess the layout</summary>{rows(old)}</details>
      </section>
    </div>
  );
}
