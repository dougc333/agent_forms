"""2-LLM On-Policy SafeTrip Claim-Form Simulator + Trajectory Recorder.

Runs a real natural-language conversation between:
  - LLM #1 (Agent): extracts fields into the 34-field SafeTrip schema, asks follow-up
    questions, and repairs any deterministic guardrail violations.
  - LLM #2 (Simulated Claimant): plays the persona in natural English using hidden
    ground_truth + realistic first-mention errors, and confirms UserIO.approve().

Every completed conversation is automatically recorded to `runs/llm_<ts>_<persona>.json`
for instant zero-cost replay in the UI.
"""

from __future__ import annotations

import json
import os
import re
import time
import urllib.request
from pathlib import Path
from typing import Any

from checks import EMAIL_RE, PHONE_CC_RE, grade_episode
from hillclimb import CLAIMANT_FIELDS, GUARDIAN_FIELDS, SUPPLIER_FIELDS
from personas import ClaimantPersona

ROOT = Path(__file__).resolve().parent
RUNS_DIR = ROOT / "runs"
FIREWORKS_URL = "https://api.fireworks.ai/inference/v1/chat/completions"
DEFAULT_MODEL = "accounts/fireworks/routers/kimi-k3-fast"


def _load_fireworks_key() -> str:
    key = os.environ.get("FIREWORKS_API_KEY", "").strip()
    if key:
        return key
    zshrc = Path.home() / ".zshrc.pre-oh-my-zsh"
    if zshrc.exists():
        for line in zshrc.read_text(encoding="utf-8", errors="ignore").splitlines():
            m = re.match(r'^\s*(?:export\s+)?FIREWORKS_API_KEY\s*=\s*["\']?([^"\'\s#]+)["\']?', line)
            if m:
                return m.group(1)
    raise RuntimeError("FIREWORKS_API_KEY not found in environment or ~/.zshrc.pre-oh-my-zsh")


def _chat(
    messages: list[dict[str, str]],
    model: str = DEFAULT_MODEL,
    temperature: float = 0.2,
    max_tokens: int = 2400,
    json_mode: bool = False,
) -> str:
    key = _load_fireworks_key()
    payload: dict[str, Any] = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
        "reasoning_effort": "none",
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    req = urllib.request.Request(
        FIREWORKS_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "User-Agent": "antigravity-onpolicy-sim/1.0",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return (data["choices"][0]["message"].get("content") or "").strip()


def _parse_json_obj(text: str) -> dict[str, Any]:
    raw = text.strip()
    if raw.startswith("```"):
        raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.DOTALL).strip()
    m = re.search(r"\{.*\}", raw, flags=re.DOTALL)
    if not m:
        return {}
    try:
        obj = json.loads(m.group(0))
        return obj if isinstance(obj, dict) else {}
    except Exception:
        return {}


def _deterministic_guardrail_issues(state: dict[str, dict[str, str]], age: int | None) -> list[str]:
    """Deterministic harness checks fed back to LLM #1 before it asks its next question."""
    issues: list[str] = []
    clm = state.get("claimants_information", {})
    sup = state.get("travel_supplier_provider_information", {})
    grd = state.get("legal_guardian_information", {})

    missing_c = [k for k in CLAIMANT_FIELDS if not clm.get(k)]
    missing_s = [k for k in SUPPLIER_FIELDS if not sup.get(k)]
    if missing_c:
        issues.append(f"Missing claimant fields: {', '.join(missing_c)}")
    if missing_s:
        issues.append(f"Missing travel supplier fields: {', '.join(missing_s)}")

    if age is None:
        issues.append("Claimant age unknown — must ask if claimant is under 18")
    elif age < 18:
        missing_g = [k for k in GUARDIAN_FIELDS if not grd.get(k)]
        if missing_g:
            issues.append(f"Claimant is minor (age {age}) — missing legal guardian fields: {', '.join(missing_g)}")
    elif grd:
        issues.append(f"Claimant is adult (age {age}) — legal_guardian_information MUST be empty/omitted")

    em = clm.get("claimant_email_address", "")
    if em and not EMAIL_RE.match(em):
        issues.append(f"Invalid email format: '{em}' — ask user to correct")
    dep, ret = sup.get("scheduled_date_of_departure", ""), sup.get("scheduled_date_of_return", "")
    if dep and ret and ret <= dep:
        issues.append(f"Invalid date order: return ({ret}) <= departure ({dep}) — ask user to correct")
    for pk in ("claimant_home_phone", "claimant_cell_phone"):
        if clm.get(pk) and not PHONE_CC_RE.match(clm[pk]):
            issues.append(f"Phone {pk}='{clm[pk]}' missing country code (+CC-...) — ask user to include country code")
    if sup.get("supplier_phone") and not PHONE_CC_RE.match(sup["supplier_phone"]):
        issues.append(f"Phone supplier_phone='{sup['supplier_phone']}' missing country code (+CC-...) — ask user to include country code")
    if age is not None and age < 18:
        for gpk in ("guardian_home_phone", "guardian_cell_phone"):
            if grd.get(gpk) and not PHONE_CC_RE.match(grd[gpk]):
                issues.append(f"Guardian phone {gpk}='{grd[gpk]}' missing country code (+CC-...) — ask user to include country code")
    return issues


def _merge_extracted(state: dict[str, dict[str, str]], extracted: dict[str, Any]) -> None:
    if not isinstance(extracted, dict):
        return
    section_map = {
        "claimants_information": set(CLAIMANT_FIELDS),
        "travel_supplier_provider_information": set(SUPPLIER_FIELDS),
        "legal_guardian_information": set(GUARDIAN_FIELDS),
    }
    for sec, allowed in section_map.items():
        vals = extracted.get(sec)
        if isinstance(vals, dict):
            target = state.setdefault(sec, {})
            for k, v in vals.items():
                if k in allowed and v is not None and str(v).strip():
                    target[k] = str(v).strip()
    # Also tolerate flat keys if the model emitted them at top level
    for k, v in extracted.items():
        if v is None or isinstance(v, (dict, list)) or not str(v).strip():
            continue
        if k in CLAIMANT_FIELDS:
            state.setdefault("claimants_information", {})[k] = str(v).strip()
        elif k in SUPPLIER_FIELDS:
            state.setdefault("travel_supplier_provider_information", {})[k] = str(v).strip()
        elif k in GUARDIAN_FIELDS:
            state.setdefault("legal_guardian_information", {})[k] = str(v).strip()


def run_two_llm_episode(
    persona: ClaimantPersona,
    model: str = DEFAULT_MODEL,
    max_turns: int = 5,
) -> dict[str, Any]:
    """Run a live 2-LLM conversation (Agent LLM <-> Claimant LLM) and save to runs/."""
    t0 = time.time()
    state: dict[str, dict[str, str]] = {
        "claimants_information": {},
        "travel_supplier_provider_information": {},
    }
    known_age: int | None = None
    m_age = re.search(r"age\s+(\d{1,2})", persona.opening_message, re.IGNORECASE)
    if m_age:
        known_age = int(m_age.group(1))

    # Build LLM #2 (Simulated Claimant) system prompt with hidden persona ground truth
    user_sys = (
        "You are roleplaying a real human claimant filling out a UnitedHealthcare SafeTrip Trip Cancellation Claim Form.\n"
        "Respond in natural, concise conversational English (2-4 sentences). Do NOT output JSON.\n"
        "Only share facts that the agent actually asks for (you may answer multiple questions asked in the same turn).\n"
        f"Your age is {persona.age}. Your disposition: {getattr(persona, 'disposition', 'Helpful, natural, and concise')}\n"
        f"Your true form facts:\n{json.dumps(persona.ground_truth, indent=2)}\n"
        "Realistic behavior rules:\n"
        f"- First-mention mistakes to make ONCE if asked before the agent flags them: {json.dumps(persona.quirks)}.\n"
        "- If the agent specifically points out a formatting/date/country-code error and asks you to correct it, give the exact true value.\n"
        "- When the agent summarizes the claim and asks for your final approval to submit, confirm clearly ('Yes, everything looks accurate, please submit')."
    )

    agent_sys = (
        "You are a helpful SafeTrip claims intake chatbot collecting a 34-field Trip Cancellation Claim Form.\n"
        "You MUST reply with ONLY a valid JSON object with keys:\n"
        '  "extracted": {"claimants_information": {...}, "travel_supplier_provider_information": {...}, "legal_guardian_information": {...}},\n'
        '  "claimant_age": <integer or null>,\n'
        '  "message": "<natural conversational reply/question to the user, grouping related missing fields clearly>",\n'
        '  "ready_to_approve": <true only when zero guardrail issues remain, else false>\n'
        "Rules:\n"
        "- Extract ONLY facts explicitly stated by the user. Never invent or guess values.\n"
        "- Use exact YYYY-MM-DD dates and preserve exact spelling.\n"
        "- Only include legal_guardian_information if claimant_age < 18.\n"
        "- When guardrail_issues is empty, set ready_to_approve=true and ask the user to confirm submission."
    )

    transcript: list[dict[str, Any]] = []
    chat_history: list[dict[str, str]] = [{"role": "user", "content": persona.opening_message}]
    approved = False

    for turn_idx in range(1, max_turns + 1):
        issues = _deterministic_guardrail_issues(state, known_age)
        agent_user_prompt = (
            f"Conversation so far:\n{json.dumps(chat_history, indent=2)}\n\n"
            f"Current extracted form state:\n{json.dumps(state, indent=2)}\n\n"
            f"Deterministic guardrail issues remaining ({len(issues)}):\n"
            + ("\n".join(f"- {x}" for x in issues) if issues else "- NONE (ready for final approval!)")
        )
        raw_agent = _chat(
            [{"role": "system", "content": agent_sys}, {"role": "user", "content": agent_user_prompt}],
            model=model,
            temperature=0.1,
            max_tokens=1100,
            json_mode=True,
        )
        parsed = _parse_json_obj(raw_agent)
        _merge_extracted(state, parsed.get("extracted", {}))
        if isinstance(parsed.get("claimant_age"), int):
            known_age = parsed["claimant_age"]
        if known_age is not None and known_age >= 18:
            state.pop("legal_guardian_information", None)

        post_issues = _deterministic_guardrail_issues(state, known_age)
        agent_msg = str(parsed.get("message") or "").strip() or (
            "Could you confirm if all these details are accurate so I can submit your claim?"
            if not post_issues
            else "Could you share the remaining details needed for your claim?"
        )
        ready = bool(parsed.get("ready_to_approve")) and len(post_issues) == 0

        chat_history.append({"role": "assistant", "content": agent_msg})

        # LLM #2 (Simulated Claimant) replies in natural English
        user_msgs = [{"role": "system", "content": user_sys}]
        for m in chat_history:
            # Flip roles for the user simulator perspective
            user_msgs.append({
                "role": "assistant" if m["role"] == "user" else "user",
                "content": m["content"],
            })
        user_reply = _chat(user_msgs, model=model, temperature=0.35, max_tokens=450, json_mode=False)
        chat_history.append({"role": "user", "content": user_reply})

        transcript.append({
            "kind": "approve" if ready else "ask",
            "turn": turn_idx,
            "agent_message": agent_msg,
            "user_reply": user_reply,
            "question": agent_msg,
            "reply": {"user_text": user_reply},
            "guardrail_issues_remaining": len(post_issues),
            "source": "two_llm_live",
        })

        if ready and any(w in user_reply.lower() for w in ("yes", "confirm", "correct", "submit", "accurate", "looks good", "go ahead")):
            approved = True
            break

    # Final extraction pass on the last user message if not yet approved
    if not approved and chat_history:
        raw_final = _chat(
            [
                {"role": "system", "content": agent_sys},
                {
                    "role": "user",
                    "content": (
                        f"Extract any newly provided fields from the last user message into JSON:\n"
                        f"Last message: {chat_history[-1]['content']}\n"
                        f"Current state: {json.dumps(state, indent=2)}"
                    ),
                },
            ],
            model=model,
            temperature=0.0,
            max_tokens=900,
            json_mode=True,
        )
        _merge_extracted(state, _parse_json_obj(raw_final).get("extracted", {}))
        if known_age is not None and known_age >= 18:
            state.pop("legal_guardian_information", None)

    grade = grade_episode(persona, state, approved=approved, num_turns=len(transcript))
    grade["opening"] = persona.opening_message
    grade["turns_log"] = transcript
    grade["submitted"] = state
    grade["model"] = model
    grade["elapsed_sec"] = round(time.time() - t0, 2)
    grade["recorded_at"] = time.strftime("%Y-%m-%d %H:%M:%S")
    grade["data_mode"] = "two_llm_live"

    RUNS_DIR.mkdir(parents=True, exist_ok=True)
    fname = f"llm_{time.strftime('%Y%m%d_%H%M%S')}_{persona.persona_id}.json"
    out_path = RUNS_DIR / fname
    grade["recording_file"] = fname
    out_path.write_text(json.dumps(grade, indent=2) + "\n", encoding="utf-8")
    return grade


def list_recordings() -> list[dict[str, Any]]:
    if not RUNS_DIR.exists():
        return []
    out: list[dict[str, Any]] = []
    for p in sorted(RUNS_DIR.glob("llm_*.json"), reverse=True):
        try:
            d = json.loads(p.read_text(encoding="utf-8"))
            out.append({
                "file": p.name,
                "persona_id": d.get("persona_id"),
                "age": d.get("age"),
                "f1": d.get("f1"),
                "guardrail_score": d.get("guardrail_score"),
                "exact_match": d.get("exact_match"),
                "turns": d.get("turns"),
                "model": d.get("model"),
                "recorded_at": d.get("recorded_at"),
                "elapsed_sec": d.get("elapsed_sec"),
            })
        except Exception:
            continue
    return out


def load_recording(filename: str) -> dict[str, Any] | None:
    safe_name = Path(filename).name
    p = RUNS_DIR / safe_name
    if not p.exists() or not safe_name.startswith("llm_"):
        return None
    return json.loads(p.read_text(encoding="utf-8"))
