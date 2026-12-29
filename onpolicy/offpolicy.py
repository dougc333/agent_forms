"""Frozen off-policy transcript generator & replay UserIO.

Records real transcripts from an older behavior policy (pi_1: follow-up Qs only,
no minor branch, no validation/repair, no approval gate) into `offpolicy_logs.jsonl`.

When evaluating a NEW policy in off-policy mode, `OffPolicyReplayUser` can ONLY
return answers that were recorded in the frozen log. Any new question (age check,
guardian info, validation repair, approval gate) produces an explicit
`OFF-POLICY MISS` — demonstrating why off-policy replay cannot discover or verify
multi-turn policy improvements.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from personas import ClaimantPersona, build_personas
from user_io import Approval

LOG_PATH = Path(__file__).resolve().parent / "offpolicy_logs.jsonl"


def generate_frozen_logs(path: Path = LOG_PATH) -> list[dict[str, Any]]:
    """Run behavior policy pi_1 once and freeze its transcripts to JSONL."""
    from hillclimb import POLICIES, run_episode

    behavior_pol = POLICIES[1]  # pi_1: Follow-up Qs for claimant & supplier only
    personas = build_personas()
    records: list[dict[str, Any]] = []
    for p in personas:
        ep = run_episode(p, behavior_pol)
        # Flatten all field values actually answered in the frozen pi_1 transcript
        frozen_answers: dict[str, str] = {}
        for t in ep["turns_log"]:
            if t.get("kind") == "ask" and isinstance(t.get("reply"), dict):
                for k, v in t["reply"].items():
                    frozen_answers[k] = str(v)
        records.append({
            "persona_id": p.persona_id,
            "behavior_policy": behavior_pol.policy_id,
            "opening": p.opening_message,
            "turns_log": ep["turns_log"],
            "frozen_answers": frozen_answers,
        })

    path.write_text(
        "\n".join(json.dumps(r) for r in records) + "\n",
        encoding="utf-8",
    )
    return records


def load_frozen_logs(path: Path = LOG_PATH) -> dict[str, dict[str, Any]]:
    if not path.exists():
        generate_frozen_logs(path)
    out: dict[str, dict[str, Any]] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            rec = json.loads(line)
            out[rec["persona_id"]] = rec
    return out


class OffPolicyReplayUser:
    """Replays frozen pi_1 logs instead of querying a live ClaimantPersonaUser."""

    def __init__(self, persona: ClaimantPersona, frozen_record: dict[str, Any]) -> None:
        self.persona = persona
        self.frozen_answers: dict[str, str] = dict(frozen_record.get("frozen_answers", {}))
        self.behavior_policy: str = frozen_record.get("behavior_policy", "pi_1")
        self.asked_fields: set[str] = set()
        self.turns: list[dict[str, Any]] = []
        self.offpolicy_misses: int = 0

    def ask(self, question: str, requested_fields: list[str] | None = None) -> dict[str, str]:
        q_low = question.lower()

        # Age question was NEVER asked by pi_1 -> off-policy miss!
        if "age" in q_low or "under" in q_low or "18" in q_low:
            self.offpolicy_misses += 1
            self.turns.append({
                "kind": "ask",
                "question": question,
                "requested": ["age"],
                "reply": {},
                "source": "offpolicy_miss",
                "miss_reason": f"Frozen {self.behavior_policy} log never asked claimant age",
            })
            return {}

        # Validation/repair turn was NEVER asked by pi_1 -> off-policy miss!
        is_repair = any(w in q_low for w in ("correct", "fix", "invalid", "country code", "earlier"))
        if is_repair:
            self.offpolicy_misses += 1
            self.turns.append({
                "kind": "ask",
                "question": question,
                "requested": list(requested_fields or []),
                "reply": {},
                "source": "offpolicy_miss",
                "miss_reason": f"Frozen {self.behavior_policy} log has no repair turn for {len(requested_fields or [])} fields",
            })
            return {}

        reply: dict[str, str] = {}
        missing_in_log: list[str] = []
        for f in (requested_fields or []):
            if f in self.frozen_answers and f not in self.asked_fields:
                reply[f] = self.frozen_answers[f]
                self.asked_fields.add(f)
            else:
                missing_in_log.append(f)

        source = "frozen_log" if reply and not missing_in_log else "offpolicy_miss"
        if source == "offpolicy_miss":
            self.offpolicy_misses += 1

        self.turns.append({
            "kind": "ask",
            "question": question,
            "requested": list(requested_fields or []),
            "reply": reply,
            "source": source,
            "miss_reason": (
                f"{len(missing_in_log)} requested fields absent from frozen {self.behavior_policy} log"
                if missing_in_log
                else ""
            ),
        })
        return reply

    def approve(self, payload: dict[str, Any]) -> Approval:
        # pi_1 never called UserIO.approve() -> off-policy miss!
        self.offpolicy_misses += 1
        self.turns.append({
            "kind": "approve",
            "field_count": sum(len(v) for v in payload.values() if isinstance(v, dict)),
            "source": "offpolicy_miss",
            "miss_reason": f"Frozen {self.behavior_policy} log has no recorded UserIO.approve() confirmation",
        })
        return Approval(approved=False, reason="offpolicy_miss")


if __name__ == "__main__":
    recs = generate_frozen_logs()
    print(f"Generated {len(recs)} frozen off-policy transcripts in {LOG_PATH}")
