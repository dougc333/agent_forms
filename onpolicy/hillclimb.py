"""On-policy SafeTrip form-filling agent policies (pi_0 -> pi_3) & hillclimbing runner.

Each policy runs FRESH multi-turn rollouts against ClaimantPersonaUser (on-policy!),
showing how each harness capability improves real multi-turn form completion:
  pi_0: Naive 1-shot extraction from opening message only (no follow-ups, no checks)
  pi_1: + Multi-turn follow-up questions for missing claimant & supplier fields
  pi_2: + Conditional branching: age < 18 -> collect 11-field legal_guardian_information
  pi_3: + Deterministic validators (email, departure < return, phone country codes) + repair turns + UserIO.approve()
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from checks import EMAIL_RE, PHONE_CC_RE, grade_episode
from personas import ClaimantPersona, build_personas
from user_io import ClaimantPersonaUser

CLAIMANT_FIELDS = [
    "account_name_and_policy_number",
    "name_of_claimant",
    "claimant_address",
    "claimant_city",
    "claimant_state",
    "claimant_postal_code",
    "claimant_country",
    "claimant_email_address",
    "claimant_home_phone",
    "claimant_cell_phone",
]
GUARDIAN_FIELDS = [
    "guardian_full_name",
    "guardian_mailing_address",
    "guardian_city",
    "guardian_state",
    "guardian_postal_code",
    "guardian_country",
    "guardian_relationship_to_participant",
    "guardian_home_phone",
    "guardian_cell_phone",
    "guardian_email_address",
    "legal_guardians_signature",
]
SUPPLIER_FIELDS = [
    "supplier_company_name",
    "supplier_address",
    "supplier_city",
    "supplier_state",
    "supplier_postal_code",
    "supplier_country",
    "supplier_contact",
    "supplier_phone",
    "date_travel_protection_plan_purchased",
    "date_of_initial_payment_deposit",
    "scheduled_date_of_departure",
    "scheduled_date_of_return",
    "air_travel_arrangement",
]


@dataclass
class AgentPolicy:
    policy_id: str
    name: str
    ask_missing: bool = False
    check_minor_guardian: bool = False
    validate_and_repair: bool = False
    validate_guardian_phones: bool = False
    require_approval: bool = False


POLICIES = [
    AgentPolicy("pi_0", "Naive 1-Shot (opening message only)"),
    AgentPolicy("pi_1", "+ Follow-Up Questions for Missing Fields", ask_missing=True),
    AgentPolicy("pi_2", "+ Conditional Age < 18 Guardian Branch", ask_missing=True, check_minor_guardian=True),
    AgentPolicy("pi_3", "+ Validators + Repair Turn + Approve Gate", ask_missing=True, check_minor_guardian=True, validate_and_repair=True, require_approval=True),
    AgentPolicy("pi_4", "+ Guardian Phone Country-Code Validator (Fixes Minors)", ask_missing=True, check_minor_guardian=True, validate_and_repair=True, validate_guardian_phones=True, require_approval=True),
]


def _extract_opening(opening: str) -> dict[str, str]:
    """Deterministic parser for whatever fields the claimant volunteered in Turn 1."""
    found: dict[str, str] = {}
    m_pol = re.search(r"(ST-\d{6})", opening)
    if m_pol:
        found["account_name_and_policy_number"] = f"SafeTrip / {m_pol.group(1)}"
    m_em = re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", opening)
    if m_em:
        found["claimant_email_address"] = m_em.group(0)
    return found


def run_episode(
    persona: ClaimantPersona,
    policy: AgentPolicy,
    offpolicy_record: dict[str, Any] | None = None,
) -> dict[str, Any]:
    if offpolicy_record is not None:
        from offpolicy import OffPolicyReplayUser
        user: Any = OffPolicyReplayUser(persona, offpolicy_record)
    else:
        user = ClaimantPersonaUser(persona)
    state: dict[str, dict[str, str]] = {
        "claimants_information": _extract_opening(persona.opening_message),
        "travel_supplier_provider_information": {},
    }

    if policy.ask_missing:
        missing_c = [k for k in CLAIMANT_FIELDS if k not in state["claimants_information"]]
        if missing_c:
            ans = user.ask("Could you provide the remaining claimant details?", missing_c)
            state["claimants_information"].update(ans)

        ans_s = user.ask("Please share your travel supplier and trip dates.", SUPPLIER_FIELDS)
        state["travel_supplier_provider_information"].update(ans_s)

    if policy.check_minor_guardian:
        age_resp = user.ask("Is the claimant under the age of 18? What is their age?")
        age = int(age_resp.get("age", "30"))
        if age < 18:
            ans_g = user.ask("Since the claimant is under 18, please provide legal guardian information.", GUARDIAN_FIELDS)
            state["legal_guardian_information"] = ans_g

    if policy.validate_and_repair:
        # On-policy deterministic validation -> targeted repair turns!
        bad_fields: list[str] = []
        clm = state["claimants_information"]
        sup = state["travel_supplier_provider_information"]

        if not EMAIL_RE.match(clm.get("claimant_email_address", "")):
            bad_fields.append("claimant_email_address")
        dep, ret = sup.get("scheduled_date_of_departure", ""), sup.get("scheduled_date_of_return", "")
        if dep and ret and ret <= dep:
            bad_fields.append("scheduled_date_of_return")
        for pk in ("claimant_home_phone", "claimant_cell_phone"):
            if clm.get(pk) and not PHONE_CC_RE.match(clm[pk]):
                bad_fields.append(pk)
        if sup.get("supplier_phone") and not PHONE_CC_RE.match(sup["supplier_phone"]):
            bad_fields.append("supplier_phone")

        grd = state.get("legal_guardian_information", {})
        if policy.validate_guardian_phones and grd:
            for gpk in ("guardian_home_phone", "guardian_cell_phone"):
                if grd.get(gpk) and not PHONE_CC_RE.match(grd[gpk]):
                    bad_fields.append(gpk)

        if bad_fields:
            fixes = user.ask(
                "Some fields failed validation (invalid email, return date earlier than departure, or missing country code). Please correct them:",
                bad_fields,
            )
            for k, v in fixes.items():
                if k in CLAIMANT_FIELDS:
                    clm[k] = v
                elif k in SUPPLIER_FIELDS:
                    sup[k] = v
                elif k in GUARDIAN_FIELDS and grd:
                    grd[k] = v

    approved = False
    if policy.require_approval:
        approved = user.approve(state).approved

    grade = grade_episode(persona, state, approved=approved, num_turns=len(user.turns))
    grade["opening"] = persona.opening_message
    grade["turns_log"] = user.turns
    grade["submitted"] = state
    grade["offpolicy_misses"] = getattr(user, "offpolicy_misses", 0)
    grade["data_mode"] = "offpolicy" if offpolicy_record is not None else "onpolicy"
    return grade


GUARDRAIL_ORDER = [
    ("minor_guardian_rule", "Minor Guardian Branch (age < 18)"),
    ("email_format", "Email Format Validator"),
    ("date_order", "Date Order (depart < return)"),
    ("phone_country_codes", "Phone Country Codes (+CC)"),
    ("guardian_phone_cc", "Guardian Phone Country Codes"),
    ("no_hallucination", "Zero Hallucinated / Wrong Fields"),
    ("human_approval_gate", "Human Approval Gate (UserIO.approve)"),
]


def summarize_guardrails(grades: list[dict[str, Any]]) -> list[dict[str, Any]]:
    n = max(1, len(grades))
    out: list[dict[str, Any]] = []
    for gid, label in GUARDRAIL_ORDER:
        passed = sum(
            1
            for ep in grades
            for g in ep.get("guardrails", [])
            if g["id"] == gid and g["passed"]
        )
        out.append({
            "id": gid,
            "label": label,
            "passed": passed,
            "total": n,
            "rate": round(passed / n, 4),
        })
    return out


def evaluate_policy(
    policy: AgentPolicy,
    personas: list[ClaimantPersona],
    offpolicy_logs: dict[str, dict[str, Any]] | None = None,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    grades = [
        run_episode(p, policy, offpolicy_record=offpolicy_logs.get(p.persona_id) if offpolicy_logs else None)
        for p in personas
    ]
    n = len(grades)
    mean_f1 = sum(g["f1"] for g in grades) / n
    exact = sum(1 for g in grades if g["exact_match"]) / n
    guard = sum(1 for g in grades if g["guardian_rule_ok"]) / n
    valid = sum(1 for g in grades if g["dates_valid"] and g["email_valid"] and g["phones_cc_valid"]) / n
    appr = sum(1 for g in grades if g["approved"]) / n
    turns = sum(g["turns"] for g in grades) / n
    offpolicy_misses = sum(g.get("offpolicy_misses", 0) for g in grades)
    g_summary = summarize_guardrails(grades)
    guardrail_rate = sum(g["rate"] for g in g_summary) / len(g_summary)

    summary = {
        "policy": policy.policy_id,
        "name": policy.name,
        "mean_f1": round(mean_f1, 4),
        "exact_match": round(exact, 4),
        "guardian_ok": round(guard, 4),
        "validation_ok": round(valid, 4),
        "approved": round(appr, 4),
        "avg_turns": round(turns, 2),
        "offpolicy_misses": offpolicy_misses,
        "guardrail_rate": round(guardrail_rate, 4),
        "guardrails": g_summary,
    }
    return summary, grades


def main() -> None:
    personas = build_personas()
    print(f"On-Policy SafeTrip Claim-Form Simulator ({len(personas)} claimant personas, 34-field schema)\n")
    print(f"{'Policy':<58} {'Mean F1':>8} {'Exact':>7} {'GuardOK':>8} {'Valid':>7} {'Appr':>6} {'Turns':>6}")
    print("-" * 106)

    best_f1 = -1.0
    ledger = []
    for pol in POLICIES:
        grades = [run_episode(p, pol) for p in personas]
        n = len(grades)
        mean_f1 = sum(g["f1"] for g in grades) / n
        exact = sum(1 for g in grades if g["exact_match"]) / n
        guard = sum(1 for g in grades if g["guardian_rule_ok"]) / n
        valid = sum(1 for g in grades if g["dates_valid"] and g["email_valid"] and g["phones_cc_valid"]) / n
        appr = sum(1 for g in grades if g["approved"]) / n
        turns = sum(g["turns"] for g in grades) / n
        accepted = mean_f1 > best_f1 or (mean_f1 == best_f1 and appr > 0)
        if accepted:
            best_f1 = mean_f1
        ledger.append({
            "policy": pol.policy_id,
            "name": pol.name,
            "mean_f1": round(mean_f1, 4),
            "exact_match": round(exact, 4),
            "guardian_ok": round(guard, 4),
            "validation_ok": round(valid, 4),
            "approved": round(appr, 4),
            "avg_turns": round(turns, 2),
            "accepted": accepted,
        })
        print(
            f"{pol.policy_id}: {pol.name:<52} {mean_f1*100:>7.1f}% {exact*100:>6.1f}% "
            f"{guard*100:>7.1f}% {valid*100:>6.1f}% {appr*100:>5.0f}% {turns:>6.1f}"
        )

    out = Path(__file__).resolve().parent / "ledger.json"
    out.write_text(json.dumps(ledger, indent=2) + "\n", encoding="utf-8")
    print(f"\nSaved on-policy hillclimb ledger to {out}")


if __name__ == "__main__":
    main()
