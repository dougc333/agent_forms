"""Export filled_forms static assets into ui/public/ for zero-backend Vercel deployment."""

from __future__ import annotations

import hashlib
import json
import shutil
from collections import defaultdict
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = HERE / "ui" / "public"
MAX_PER_FORM_SPLIT = 2  # keeps static bundle ~30-45 MB with zero 404s


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True, exist_ok=True)

    # 1) /api/specs.json and /api/review.json
    specs = {
        g.parent.name: json.loads(g.read_text(encoding="utf-8"))
        for g in sorted((HERE / "groups").glob("*/spec.json"))
    }
    (OUT / "api").mkdir(parents=True, exist_ok=True)
    (OUT / "api" / "specs.json").write_text(json.dumps(specs), encoding="utf-8")

    def stamp(form: str) -> str:
        fields = next(g["forms"][form]["fields"] for g in specs.values() if form in g["forms"])
        return hashlib.sha256(json.dumps(fields, sort_keys=True).encode()).hexdigest()[:16]

    review_path = HERE / "schema_review.json"
    raw_review = json.loads(review_path.read_text(encoding="utf-8")) if review_path.is_file() else {}
    if raw_review and "marks" not in raw_review:
        raw_review = {"marks": raw_review}
    review_out = {
        "marks": raw_review.get("marks", {}),
        "approved": {
            f: {**a, "current": a["schema"] == stamp(f)}
            for f, a in raw_review.get("approved", {}).items()
            if any(f in g["forms"] for g in specs.values())
        },
    }
    (OUT / "api" / "review.json").write_text(json.dumps(review_out), encoding="utf-8")

    # 2) Blank PDFs referenced by specs -> public/forms/
    blank_pdfs = {f["pdf"] for g in specs.values() for f in g["forms"].values()}
    (OUT / "forms").mkdir(parents=True, exist_ok=True)
    for pdf_name in sorted(blank_pdfs):
        src = ROOT / "forms" / pdf_name
        if src.is_file():
            shutil.copy2(src, OUT / "forms" / pdf_name)

    # 3) Top-level metadata files
    for name in ("EXPERIMENTS.jsonl", "sendback.json"):
        src = HERE / name
        if src.is_file():
            shutil.copy2(src, OUT / name)

    (OUT / "data").mkdir(parents=True, exist_ok=True)
    (OUT / "answers").mkdir(parents=True, exist_ok=True)
    (OUT / "replay").mkdir(parents=True, exist_ok=True)
    for rel in ("data/boxes.json", "answers/scores.json", "answers/hands.json", "answers/agree.json", "replay/summary.json"):
        src = HERE / rel
        if src.is_file():
            shutil.copy2(src, OUT / rel)

    # 4) Select representative filled PDFs (prefer test_* splits + dev_errors/sendback)
    all_items: list[dict[str, Any]] = json.loads((HERE / "data" / "index.json").read_text(encoding="utf-8"))
    counts: dict[tuple[str, str], int] = defaultdict(int)
    selected_items: list[dict[str, Any]] = []
    selected_keys: set[tuple[str, str]] = set()

    for item in all_items:
        split = item["split"]
        form_name = item.get("form") or item.get("name") or "unknown"
        item_id = item["id"]
        pdf_src = HERE / "data" / split / f"{item_id}.pdf"
        json_src = HERE / "data" / split / f"{item_id}.json"
        if not pdf_src.is_file() or not json_src.is_file():
            continue
        if counts[(split, form_name)] >= MAX_PER_FORM_SPLIT:
            continue
        counts[(split, form_name)] += 1
        selected_items.append(item)
        selected_keys.add((split, item_id))

        for folder, exts in (("data", (".pdf", ".json")), ("answers", (".json",)), ("replay", (".json",))):
            for ext in exts:
                src = HERE / folder / split / f"{item_id}{ext}"
                if src.is_file():
                    dst = OUT / folder / split / f"{item_id}{ext}"
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(src, dst)

    (OUT / "data" / "index.json").write_text(json.dumps(selected_items), encoding="utf-8")

    # Filter sendback_notes.json to exported (split, id) pairs so every row opens a real PDF
    sb_src = HERE / "sendback_notes.json"
    if sb_src.is_file():
        sb_notes = json.loads(sb_src.read_text(encoding="utf-8"))
        filtered_sb = [n for n in sb_notes if (n.get("split"), n.get("id")) in selected_keys]
        (OUT / "sendback_notes.json").write_text(json.dumps(filtered_sb), encoding="utf-8")
        print(f"EXPORTED sendback_notes: {len(filtered_sb)} / {len(sb_notes)}")

    total_mb = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file()) / (1024 * 1024)
    print(f"EXPORTED filled_forms: {len(selected_items)} / {len(all_items)} PDFs | {len(blank_pdfs)} blank PDFs | {total_mb:.2f} MB total")


if __name__ == "__main__":
    main()
