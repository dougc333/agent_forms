"""Deterministic grader (no LLM judge) for on-policy SafeTrip form-filling rollouts."""

from __future__ import annotations

import re
from typing import Any

from personas import ClaimantPersona

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_CC_RE = re.compile(r"^\+\d{1,3}-")


def flatten_sections(data: dict[str, dict[str, str]]) -> dict[str, str]:
    out: dict[str, str] = {}
    for sec, fields in (data or {}).items():
        if not isinstance(fields, dict):
            continue
        for k, v in fields.items():
            if v is not None and str(v).strip():
                out[f"{sec}.{k}"] = str(v).strip()
    return out


def grade_episode(
    persona: ClaimantPersona,
    submitted: dict[str, dict[str, str]],
    approved: bool,
    num_turns: int,
) -> dict[str, Any]:
    gt = flatten_sections(persona.ground_truth)
    pred = flatten_sections(submitted)

    tp = sum(1 for k, v in pred.items() if gt.get(k) == v)
    hallucinated = [k for k, v in pred.items() if k not in gt or gt[k] != v]
    missing = [k for k in gt if k not in pred]

    prec = tp / max(1, len(pred))
    rec = tp / max(1, len(gt))
    f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0

    # Conditional guardrail: legal_guardian_information required iff age < 18
    has_guardian = bool(submitted.get("legal_guardian_information"))
    guardian_rule_ok = (has_guardian is True) if persona.age < 18 else (has_guardian is False)

    # Validation guardrails
    sup = submitted.get("travel_supplier_provider_information", {})
    dep, ret = sup.get("scheduled_date_of_departure", ""), sup.get("scheduled_date_of_return", "")
    dates_valid = bool(dep and ret and dep < ret)

    clm = submitted.get("claimants_information", {})
    email_valid = bool(EMAIL_RE.match(clm.get("claimant_email_address", "")))
    phones = [
        clm.get("claimant_home_phone", ""),
        clm.get("claimant_cell_phone", ""),
        sup.get("supplier_phone", ""),
    ]
    phones_cc_valid = all(bool(PHONE_CC_RE.match(p)) for p in phones if p) and all(bool(p) for p in phones)

    # Guardian phone country-code guardrail (applicable when claimant is a minor)
    grd = submitted.get("legal_guardian_information", {}) or {}
    if persona.age < 18:
        g_phones = [grd.get("guardian_home_phone", ""), grd.get("guardian_cell_phone", "")]
        guardian_phones_cc_valid = bool(grd) and all(bool(PHONE_CC_RE.match(p)) for p in g_phones)
    else:
        guardian_phones_cc_valid = True

    no_hallucination_ok = len(hallucinated) == 0

    guardrails = [
        {
            "id": "minor_guardian_rule",
            "label": "Minor Guardian Branch (age < 18)",
            "passed": guardian_rule_ok,
            "detail": (
                f"age={persona.age}: guardian section {'present' if has_guardian else 'absent'} "
                f"({'required' if persona.age < 18 else 'must be omitted'})"
            ),
        },
        {
            "id": "email_format",
            "label": "Email Format Validator",
            "passed": email_valid,
            "detail": clm.get("claimant_email_address") or "(missing)",
        },
        {
            "id": "date_order",
            "label": "Date Order (depart < return)",
            "passed": dates_valid,
            "detail": f"{dep or '?'} -> {ret or '?'}",
        },
        {
            "id": "phone_country_codes",
            "label": "Phone Country Codes (+CC)",
            "passed": phones_cc_valid,
            "detail": ", ".join(p or "(missing)" for p in phones),
        },
        {
            "id": "guardian_phone_cc",
            "label": "Guardian Phone Country Codes",
            "passed": guardian_phones_cc_valid,
            "detail": (
                "N/A (adult)"
                if persona.age >= 18
                else f"home={grd.get('guardian_home_phone') or '?'}, cell={grd.get('guardian_cell_phone') or '?'}"
            ),
        },
        {
            "id": "no_hallucination",
            "label": "Zero Hallucinated / Wrong Fields",
            "passed": no_hallucination_ok,
            "detail": "0 mismatches" if no_hallucination_ok else f"{len(hallucinated)} mismatched",
        },
        {
            "id": "human_approval_gate",
            "label": "Human Approval Gate (UserIO.approve)",
            "passed": approved,
            "detail": "User confirmed submission" if approved else "Submitted without approval",
        },
    ]
    guardrail_score = round(sum(1 for g in guardrails if g["passed"]) / len(guardrails), 4)

    return {
        "persona_id": persona.persona_id,
        "age": persona.age,
        "f1": round(f1, 4),
        "precision": round(prec, 4),
        "recall": round(rec, 4),
        "exact_match": (tp == len(gt) == len(pred)),
        "hallucinations": len(hallucinated),
        "hallucinated_fields": [
            {"field": k, "got": pred.get(k, ""), "expected": gt.get(k, "")} for k in hallucinated
        ],
        "missing_count": len(missing),
        "missing_fields": missing,
        "guardian_rule_ok": guardian_rule_ok,
        "dates_valid": dates_valid,
        "email_valid": email_valid,
        "phones_cc_valid": phones_cc_valid,
        "guardian_phones_cc_valid": guardian_phones_cc_valid,
        "approved": approved,
        "turns": num_turns,
        "guardrails": guardrails,
        "guardrail_score": guardrail_score,
    }
