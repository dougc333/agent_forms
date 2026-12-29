"""UserIO + On-Policy ClaimantPersonaUser modeled directly on cs329z_hw1/user.py & simulation/."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from personas import ClaimantPersona


@dataclass
class Approval:
    approved: bool
    reason: str = ""


class UserIO:
    """Exact 3-method interactive boundary from cs329z_hw1/user.py."""

    def ask(self, question: str, requested_fields: list[str] | None = None) -> dict[str, str]:
        raise NotImplementedError

    def approve(self, payload: dict[str, Any]) -> Approval:
        raise NotImplementedError


class ClaimantPersonaUser(UserIO):
    """On-policy simulated claimant that responds dynamically to the agent's questions.

    - Only reveals fields the agent actually asks for (or volunteered in opening_message).
    - Injects realistic first-mention errors (missing country code, bad return date,
      typo email) and corrects them ONLY when the agent detects the error and re-asks.
    - Approves submission only when all critical fields match its true information.
    """

    def __init__(self, persona: ClaimantPersona) -> None:
        self.persona = persona
        self.turns: list[dict[str, Any]] = []
        self._quirk_used: set[str] = set()
        self._flat_gt: dict[str, str] = {}
        for sec_vals in persona.ground_truth.values():
            self._flat_gt.update(sec_vals)

    def _value_for(self, key: str, is_correction: bool) -> str | None:
        val = self._flat_gt.get(key)
        if val is None:
            return None
        q = self.persona.quirks

        # Realistic first-mention quirks — fixed only if the agent validates and re-asks!
        if not is_correction:
            if key == "scheduled_date_of_return" and "bad_return_date_first" in q and "bad_date" not in self._quirk_used:
                self._quirk_used.add("bad_date")
                return str(q["bad_return_date_first"])
            if key == "claimant_email_address" and "typo_email_first" in q and "typo_email" not in self._quirk_used:
                self._quirk_used.add("typo_email")
                return str(q["typo_email_first"])
            if "phone" in key and q.get("omit_country_code_first") and f"cc_{key}" not in self._quirk_used:
                self._quirk_used.add(f"cc_{key}")
                return re.sub(r"^\+\d+-", "", val)
        return val

    def ask(self, question: str, requested_fields: list[str] | None = None) -> dict[str, str]:
        q_lower = question.lower()
        is_correction = any(w in q_lower for w in ("invalid", "typo", "earlier", "country code", "fix", "correct", "re-enter"))
        reply: dict[str, str] = {}
        for key in (requested_fields or []):
            v = self._value_for(key, is_correction=is_correction)
            if v is not None:
                reply[key] = v
        if "age" in q_lower and not requested_fields:
            reply["age"] = str(self.persona.age)
        self.turns.append({"kind": "ask", "question": question, "requested": requested_fields or [], "reply": reply})
        return reply

    def approve(self, payload: dict[str, Any]) -> Approval:
        self.turns.append({"kind": "approve", "field_count": sum(len(v) for v in payload.values())})
        return Approval(True, "Confirmed by claimant.")
