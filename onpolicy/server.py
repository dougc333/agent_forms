"""FastAPI server for the On-Policy vs. Off-Policy SafeTrip Claim-Form Simulator & Guardrails UI."""

from __future__ import annotations

import threading
import time
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from held_out import load_locked_held_out
from hillclimb import POLICIES, evaluate_policy, run_episode, summarize_guardrails
from llm_sim import list_recordings, load_recording, run_two_llm_episode
from offpolicy import load_frozen_logs
from personas import build_personas

ROOT = Path(__file__).resolve().parent
UI_DIST = ROOT / "ui" / "dist"

app = FastAPI(title="On-Policy Claim-Form Simulator")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class State:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.reset()

    def reset(self, data_mode: str = "onpolicy") -> None:
        self.status: str = "idle"
        self.data_mode: str = data_mode
        self.phase: str = ""
        self.history: list[dict[str, Any]] = []
        self.episodes: dict[str, list[dict[str, Any]]] = {}
        self.held_out_summary: dict[str, Any] | None = None
        self.error: str | None = None
        self.logs: list[str] = []

    def log(self, msg: str) -> None:
        ts = time.strftime("%H:%M:%S")
        with self.lock:
            self.logs.append(f"[{ts}] {msg}")

    def snapshot(self) -> dict[str, Any]:
        with self.lock:
            return {
                "status": self.status,
                "data_mode": self.data_mode,
                "phase": self.phase,
                "history": list(self.history),
                "held_out_summary": self.held_out_summary,
                "error": self.error,
                "logs": list(self.logs),
            }


STATE = State()


def _worker(data_mode: str) -> None:
    try:
        personas = build_personas()
        offpolicy_logs = load_frozen_logs() if data_mode == "offpolicy" else None
        best_f1 = -1.0
        best_pol = POLICIES[0]

        for pol in POLICIES:
            with STATE.lock:
                STATE.phase = f"[{data_mode}] Running {pol.policy_id}: {pol.name}"
            STATE.log(f"[{data_mode}] Running {pol.policy_id} ({pol.name}) across {len(personas)} personas...")
            time.sleep(0.2)
            summ, grades = evaluate_policy(pol, personas, offpolicy_logs=offpolicy_logs)
            accepted = summ["mean_f1"] > best_f1
            delta = 0.0 if best_f1 < 0 else round(summ["mean_f1"] - best_f1, 4)
            if accepted:
                best_f1 = summ["mean_f1"]
                best_pol = pol
            entry = {**summ, "delta": delta, "accepted": accepted}
            with STATE.lock:
                STATE.history.append(entry)
                STATE.episodes[pol.policy_id] = grades
            STATE.log(
                f"[{data_mode}] {pol.policy_id} ({'ACCEPTED' if accepted else 'STALLED'}): "
                f"F1={summ['mean_f1']*100:.1f}%, Guardrails={summ['guardrail_rate']*100:.1f}%, "
                f"Misses={summ['offpolicy_misses']}"
            )

        # Evaluate the final winning policy ONCE on the hash-locked held-out test set (totals only!)
        with STATE.lock:
            STATE.phase = f"Scoring winner ({best_pol.policy_id}) on locked held-out set (12 unseen personas)..."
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
        with STATE.lock:
            STATE.held_out_summary = ho_summary
            STATE.status = "done"
            STATE.phase = "Completed"
        STATE.log(
            f"Locked Held-Out ({hn} unseen personas, sha256:{lock_hash}): "
            f"Mean F1={ho_summary['mean_f1']*100:.1f}%, Guardrails={ho_summary['guardrail_rate']*100:.1f}%, "
            f"Exact={ho_summary['exact_match']*100:.1f}% (totals only)."
        )
    except Exception as exc:  # noqa: BLE001
        with STATE.lock:
            STATE.status = "error"
            STATE.phase = "Error"
            STATE.error = f"{type(exc).__name__}: {exc}"
        STATE.log(f"ERROR: {type(exc).__name__}: {exc}")


@app.get("/api/status")
def get_status() -> dict[str, Any]:
    return STATE.snapshot()


@app.post("/api/start")
def start(data_mode: str = Query(default="onpolicy", pattern="^(onpolicy|offpolicy)$")) -> dict[str, Any]:
    with STATE.lock:
        if STATE.status == "running":
            raise HTTPException(status_code=409, detail="Already running")
        STATE.reset(data_mode=data_mode)
        STATE.status = "running"
        STATE.phase = f"Starting ({data_mode})..."
        threading.Thread(target=_worker, args=(data_mode,), daemon=True).start()
    return STATE.snapshot()


@app.get("/api/episodes/{policy_id}")
def get_episodes(policy_id: str) -> list[dict[str, Any]]:
    with STATE.lock:
        eps = STATE.episodes.get(policy_id)
    if eps is None:
        raise HTTPException(status_code=404, detail="No episodes for policy yet")
    return eps


# --- 2-LLM Live Simulator + Recorded Trajectory Replay ---
LLM_LOCK = threading.Lock()
LLM_STATE: dict[str, Any] = {
    "status": "idle",
    "persona_id": None,
    "phase": "",
    "latest": None,
    "error": None,
}


FIREWORKS_MODELS = [
    {"id": "accounts/fireworks/routers/kimi-k3-fast", "label": "Fireworks · Kimi K3 Fast (Recommended)"},
    {"id": "accounts/fireworks/models/kimi-k3", "label": "Fireworks · Kimi K3"},
    {"id": "accounts/fireworks/routers/kimi-k3p1-pro-ultrafast", "label": "Fireworks · Kimi K3.1 Pro Ultrafast"},
    {"id": "accounts/fireworks/routers/deepseek-v4p1-flash-1017-ultrafast", "label": "Fireworks · DeepSeek V4.1 Flash Ultrafast"},
    {"id": "accounts/fireworks/models/deepseek-v4p1-flash", "label": "Fireworks · DeepSeek V4.1 Flash"},
    {"id": "accounts/fireworks/models/qwen4-max", "label": "Fireworks · Qwen4 Max"},
]
ALLOWED_MODEL_IDS = {m["id"] for m in FIREWORKS_MODELS}


def _llm_worker(persona_id: str, model: str) -> None:
    try:
        personas = {p.persona_id: p for p in build_personas()}
        persona = personas.get(persona_id)
        if persona is None:
            raise ValueError(f"Unknown persona: {persona_id}")
        with LLM_LOCK:
            LLM_STATE["phase"] = f"Running 2-LLM Live ({persona_id} · {model.split('/')[-1]})..."
        result = run_two_llm_episode(persona, model=model)
        with LLM_LOCK:
            LLM_STATE["status"] = "done"
            LLM_STATE["phase"] = f"Recorded {result.get('recording_file')}"
            LLM_STATE["latest"] = result
    except Exception as exc:  # noqa: BLE001
        with LLM_LOCK:
            LLM_STATE["status"] = "error"
            LLM_STATE["phase"] = "Error"
            LLM_STATE["error"] = f"{type(exc).__name__}: {exc}"


@app.post("/api/llm/run")
def llm_run(
    persona_id: str = Query(default="p05_minor_with_bad_date"),
    model: str = Query(default="accounts/fireworks/routers/kimi-k3-fast"),
) -> dict[str, Any]:
    if model not in ALLOWED_MODEL_IDS:
        raise HTTPException(status_code=400, detail=f"Unsupported model: {model}")
    with LLM_LOCK:
        if LLM_STATE["status"] == "running":
            raise HTTPException(status_code=409, detail="2-LLM simulation already running")
        LLM_STATE.update({
            "status": "running",
            "persona_id": persona_id,
            "model": model,
            "phase": f"Starting 2-LLM Live ({persona_id} · {model.split('/')[-1]})...",
            "error": None,
        })
        threading.Thread(target=_llm_worker, args=(persona_id, model), daemon=True).start()
        return {**LLM_STATE, "models": FIREWORKS_MODELS, "recordings": list_recordings()}


@app.get("/api/llm/status")
def llm_status() -> dict[str, Any]:
    with LLM_LOCK:
        return {**LLM_STATE, "models": FIREWORKS_MODELS, "recordings": list_recordings()}


@app.get("/api/llm/recordings")
def llm_recordings() -> list[dict[str, Any]]:
    return list_recordings()


@app.get("/api/llm/recordings/{filename}")
def llm_recording_detail(filename: str) -> dict[str, Any]:
    rec = load_recording(filename)
    if rec is None:
        raise HTTPException(status_code=404, detail="Recording not found")
    return rec


if UI_DIST.exists():
    app.mount("/", StaticFiles(directory=str(UI_DIST), html=True), name="ui")
