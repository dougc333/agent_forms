"""Export precomputed on-policy, off-policy, and 2-LLM recordings for static Vercel deploy."""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from held_out import load_locked_held_out
from hillclimb import POLICIES, evaluate_policy, run_episode, summarize_guardrails
from llm_sim import list_recordings
from offpolicy import load_frozen_logs
from personas import build_personas

OUT = HERE / "ui" / "public" / "saved"
FIREWORKS_MODELS = [
    {"id": "accounts/fireworks/routers/kimi-k3-fast", "label": "Kimi K3 Fast (Fireworks)"},
    {"id": "accounts/fireworks/models/deepseek-v3p1", "label": "DeepSeek V3.1 (Fireworks)"},
]


def export_mode(data_mode: str) -> None:
    mode_dir = OUT / data_mode
    ep_dir = mode_dir / "episodes"
    ep_dir.mkdir(parents=True, exist_ok=True)

    personas = build_personas()
    offpolicy_logs = load_frozen_logs() if data_mode == "offpolicy" else None
    best_f1 = -1.0
    best_pol = POLICIES[0]
    history: list[dict[str, Any]] = []
    logs: list[str] = []

    for pol in POLICIES:
        logs.append(f"[{data_mode}] Running {pol.policy_id} ({pol.name}) across {len(personas)} personas...")
        summ, grades = evaluate_policy(pol, personas, offpolicy_logs=offpolicy_logs)
        accepted = summ["mean_f1"] > best_f1
        delta = 0.0 if best_f1 < 0 else round(summ["mean_f1"] - best_f1, 4)
        if accepted:
            best_f1 = summ["mean_f1"]
            best_pol = pol
        history.append({**summ, "delta": delta, "accepted": accepted})
        (ep_dir / f"{pol.policy_id}.json").write_text(json.dumps(grades, indent=2), encoding="utf-8")
        logs.append(
            f"[{data_mode}] {pol.policy_id} ({'ACCEPTED' if accepted else 'STALLED'}): "
            f"F1={summ['mean_f1']*100:.1f}%, Guardrails={summ['guardrail_rate']*100:.1f}%, "
            f"Misses={summ['offpolicy_misses']}"
        )

    ho_personas, lock_hash = load_locked_held_out()
    ho_grades = [run_episode(p, best_pol) for p in ho_personas]
    hn = len(ho_grades)
    ho_guardrails = summarize_guardrails(ho_grades)
    ho_summary = {
        "policy": best_pol.policy_id,
        "count": hn,
        "lock_hash": lock_hash,
        "mean_f1": round(sum(g["f1"] for g in ho_grades) / hn, 4),
        "exact_match": round(sum(1 for g in ho_grades if g["exact_match"]) / hn, 4),
        "guardian_ok": round(sum(1 for g in ho_grades if g["guardian_rule_ok"]) / hn, 4),
        "validation_ok": round(sum(1 for g in ho_grades if g["dates_valid"] and g["email_valid"] and g["phones_cc_valid"]) / hn, 4),
        "approved": round(sum(1 for g in ho_grades if g["approved"]) / hn, 4),
        "guardrail_rate": round(sum(g["rate"] for g in ho_guardrails) / len(ho_guardrails), 4),
        "guardrails": ho_guardrails,
        "avg_turns": round(sum(g["turns"] for g in ho_grades) / hn, 2),
    }
    logs.append(
        f"Locked Held-Out ({hn} unseen personas, sha256:{lock_hash}): "
        f"Mean F1={ho_summary['mean_f1']*100:.1f}%, Guardrails={ho_summary['guardrail_rate']*100:.1f}%, "
        f"Exact={ho_summary['exact_match']*100:.1f}% (totals only)."
    )
    status = {
        "status": "done",
        "data_mode": data_mode,
        "phase": "Completed",
        "history": history,
        "held_out_summary": ho_summary,
        "error": None,
        "logs": logs,
    }
    (mode_dir / "status.json").write_text(json.dumps(status, indent=2), encoding="utf-8")
    print(f"EXPORTED {data_mode:<10} | winner={best_pol.policy_id} | held_out_f1={ho_summary['mean_f1']*100:.1f}%")


def export_llm_recordings() -> None:
    rec_out = OUT / "llm" / "recordings"
    rec_out.mkdir(parents=True, exist_ok=True)
    recordings = list_recordings()
    runs_dir = HERE / "runs"
    for item in recordings:
        src = runs_dir / item["file"]
        if src.is_file():
            shutil.copy2(src, rec_out / item["file"])
    llm_status = {
        "status": "idle",
        "persona_id": None,
        "phase": "Saved 2-LLM recordings ready for replay",
        "error": None,
        "latest": None,
        "models": FIREWORKS_MODELS,
        "recordings": recordings,
    }
    (OUT / "llm" / "status.json").write_text(json.dumps(llm_status, indent=2), encoding="utf-8")
    print(f"EXPORTED llm recordings: {len(recordings)} files")


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    export_mode("onpolicy")
    export_mode("offpolicy")
    export_llm_recordings()
    total_kb = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file()) / 1024
    print(f"Done! Exported {OUT} ({total_kb:.1f} KB)")


if __name__ == "__main__":
    main()
