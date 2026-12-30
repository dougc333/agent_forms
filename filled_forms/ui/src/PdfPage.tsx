import { useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { Field } from "./App";
pdfjs.GlobalWorkerOptions.workerSrc = worker;

type Props = { url: string; page: number; fields: [string, Field][]; active: string | null; hidden: boolean; onHover: (k: string | null) => void; onPages: (n: number) => void; looks?: Record<string, string> };

export default function PdfPage({ url, page, fields, active, hidden, onHover, onPages, looks }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<{ url: string; pdf: pdfjs.PDFDocumentProxy } | null>(null);
  const [size, setSize] = useState<[number, number]>([612, 792]);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    const task = pdfjs.getDocument({ url });
    setError("");
    task.promise.then((pdf) => { if (live) { setDoc({ url, pdf }); onPages(pdf.numPages); } }, (e) => live && setError(String(e.message ?? e)));
    return () => { live = false; void task.destroy(); };
  }, [url]);

  useEffect(() => {
    if (!doc || doc.url !== url || page > doc.pdf.numPages) return;
    let live = true;
    let job: pdfjs.RenderTask | undefined;
    void (async () => {
      const p = await doc.pdf.getPage(page);
      if (!live || !canvas.current) return;
      const v = p.getViewport({ scale: 2 });
      const c = canvas.current;
      c.width = v.width; c.height = v.height;
      setSize([v.width / 2, v.height / 2]);
      job = p.render({ canvasContext: c.getContext("2d")!, viewport: v });
      await job.promise;
    })().catch((e) => { if (live && e?.name !== "RenderingCancelledException") setError(String(e.message ?? e)); });
    return () => { live = false; job?.cancel(); };
  }, [doc, url, page]);

  const [w, h] = size;
  return (
    <div className="paper">
      {error && <p className="error">This PDF could not be shown: {error}</p>}
      <canvas ref={canvas} aria-label={`Page ${page} of the filled form`} />
      {fields.map(([k, f]) => {
        const [x0, y0, x1, y1] = f.box;
        const look = looks ? looks[k.split("|")[0]] : hidden ? "covered" : f.value === null ? "empty" : "filled";
        return <div key={k} className={`box ${look} ${active === k || (active && k.split("|")[0] === active) ? "active" : ""}`} onMouseEnter={() => onHover(k)} onMouseLeave={() => onHover(null)}
          style={{ left: `${(x0 / w) * 100}%`, top: `${(y0 / h) * 100}%`, width: `${((x1 - x0) / w) * 100}%`, height: `${((y1 - y0) / h) * 100}%` }} />;
      })}
    </div>
  );
}
