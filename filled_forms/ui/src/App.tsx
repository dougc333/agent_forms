import { useEffect, useState } from "react";
import Forms from "./Forms";
import Learning from "./Learning";
import Schema from "./Schema";
import SendBack from "./SendBack";

export type Field = { value: string | null; kind: "text" | "date" | "check" | "choice"; page: number; box: [number, number, number, number]; iso?: string; one_box_per_letter?: boolean };
type View = "schema" | "learning" | "send" | "forms";
const here = (): View => (location.hash === "#learning" || location.hash === "#climb" ? "learning" : location.hash === "#send" ? "send" : location.hash === "#forms" ? "forms" : "schema");

export default function App() {
  const [view, setView] = useState<View>(here);
  useEffect(() => { const f = () => setView(here()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  const tab = (v: View, name: string) => <a href={`#${v}`} aria-current={view === v ? "page" : undefined}>{name}</a>;
  return (
    <div className="app">
      <header><h1>Form reader</h1><nav className="top" aria-label="Main">{tab("schema", "Schema")}{tab("learning", "Learning")}{tab("send", "Send back")}</nav><a className="aside" href="#forms" aria-current={view === "forms" ? "page" : undefined}>Browse filled forms</a></header>
      {view === "schema" ? <Schema /> : view === "learning" ? <Learning /> : view === "send" ? <SendBack /> : <Forms />}
    </div>
  );
}
