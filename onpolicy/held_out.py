"""Hash-locked held-out test set of 12 unseen SafeTrip claimant personas.

Never inspected during practice hillclimbing; evaluated ONLY ONCE on the final
winning policy, returning aggregate totals only (modeled on search_evals/loop.py).
"""

from __future__ import annotations

import hashlib
import json

from personas import ClaimantPersona

_RAW_HELD_OUT = [
    (
        "ho01_adult_canada",
        "Claire Beaumont",
        38,
        "Filing a cancellation claim for Claire Beaumont, policy ST-310401, Montreal QC.",
        {
            "claimants_information": {
                "account_name_and_policy_number": "SafeTrip / ST-310401",
                "name_of_claimant": "Claire Beaumont",
                "claimant_address": "1200 Rue Peel",
                "claimant_city": "Montreal",
                "claimant_state": "QC",
                "claimant_postal_code": "H3B 2T6",
                "claimant_country": "Canada",
                "claimant_email_address": "claire.beaumont@example.ca",
                "claimant_home_phone": "+1-514-555-0120",
                "claimant_cell_phone": "+1-514-555-0198",
            },
            "travel_supplier_provider_information": {
                "supplier_company_name": "Laurentian Travel Group",
                "supplier_address": "450 Blvd Rene-Levesque",
                "supplier_city": "Montreal",
                "supplier_state": "QC",
                "supplier_postal_code": "H2Z 1V7",
                "supplier_country": "Canada",
                "supplier_contact": "Jean-Luc Roy",
                "supplier_phone": "+1-514-555-0175",
                "date_travel_protection_plan_purchased": "2026-07-22",
                "date_of_initial_payment_deposit": "2026-07-20",
                "scheduled_date_of_departure": "2026-11-05",
                "scheduled_date_of_return": "2026-11-14",
                "air_travel_arrangement": "Air Canada direct",
            },
        },
        {"omit_country_code_first": True},
    ),
    (
        "ho02_minor_12_guardian",
        "Noah Kim",
        12,
        "Hi, I need to cancel a school trip for my 12-year-old son Noah Kim. Policy ST-310402.",
        {
            "claimants_information": {
                "account_name_and_policy_number": "SafeTrip / ST-310402",
                "name_of_claimant": "Noah Kim",
                "claimant_address": "55 Elmwood Ave",
                "claimant_city": "Denver",
                "claimant_state": "CO",
                "claimant_postal_code": "80203",
                "claimant_country": "USA",
                "claimant_email_address": "minji.kim@example.com",
                "claimant_home_phone": "+1-303-555-0110",
                "claimant_cell_phone": "+1-303-555-0166",
            },
            "legal_guardian_information": {
                "guardian_full_name": "Minji Kim",
                "guardian_mailing_address": "55 Elmwood Ave",
                "guardian_city": "Denver",
                "guardian_state": "CO",
                "guardian_postal_code": "80203",
                "guardian_country": "USA",
                "guardian_relationship_to_participant": "Mother",
                "guardian_home_phone": "+1-303-555-0110",
                "guardian_cell_phone": "+1-303-555-0166",
                "guardian_email_address": "minji.kim@example.com",
                "legal_guardians_signature": "Minji Kim",
            },
            "travel_supplier_provider_information": {
                "supplier_company_name": "Rocky Mountain Youth Tours",
                "supplier_address": "900 16th St",
                "supplier_city": "Denver",
                "supplier_state": "CO",
                "supplier_postal_code": "80202",
                "supplier_country": "USA",
                "supplier_contact": "David Park",
                "supplier_phone": "+1-303-555-0182",
                "date_travel_protection_plan_purchased": "2026-06-10",
                "date_of_initial_payment_deposit": "2026-06-05",
                "scheduled_date_of_departure": "2026-10-12",
                "scheduled_date_of_return": "2026-10-19",
                "air_travel_arrangement": "Southwest Airlines",
            },
        },
        {"omit_country_code_first": True, "bad_return_date_first": "2026-10-08"},
    ),
    (
        "ho03_senior_cruise",
        "Arthur Pendelton",
        71,
        "Hello, Arthur Pendelton here, age 71. Canceling my Alaska cruise, policy ST-310403.",
        {
            "claimants_information": {
                "account_name_and_policy_number": "SafeTrip / ST-310403",
                "name_of_claimant": "Arthur Pendelton",
                "claimant_address": "704 Magnolia Dr",
                "claimant_city": "Savannah",
                "claimant_state": "GA",
                "claimant_postal_code": "31401",
                "claimant_country": "USA",
                "claimant_email_address": "arthur.p@example.com",
                "claimant_home_phone": "+1-912-555-0144",
                "claimant_cell_phone": "+1-912-555-0191",
            },
            "travel_supplier_provider_information": {
                "supplier_company_name": "Glacier Bay Voyages",
                "supplier_address": "200 Alaskan Way",
                "supplier_city": "Seattle",
                "supplier_state": "WA",
                "supplier_postal_code": "98104",
                "supplier_country": "USA",
                "supplier_contact": "Rachel Green",
                "supplier_phone": "+1-206-555-0130",
                "date_travel_protection_plan_purchased": "2026-05-14",
                "date_of_initial_payment_deposit": "2026-05-10",
                "scheduled_date_of_departure": "2026-09-04",
                "scheduled_date_of_return": "2026-09-15",
                "air_travel_arrangement": "Included in cruise package",
            },
        },
        {"typo_email_first": "arthur.p_invalid", "bad_return_date_first": "2026-09-01"},
    ),
    (
        "ho04_germany_business",
        "Lukas Weber",
        45,
        "Need to claim canceled trip. Lukas Weber, policy ST-310404, Munich.",
        {
            "claimants_information": {
                "account_name_and_policy_number": "SafeTrip / ST-310404",
                "name_of_claimant": "Lukas Weber",
                "claimant_address": "Maximilianstr 18",
                "claimant_city": "Munich",
                "claimant_state": "BY",
                "claimant_postal_code": "80539",
                "claimant_country": "Germany",
                "claimant_email_address": "l.weber@example.de",
                "claimant_home_phone": "+49-89-555-0112",
                "claimant_cell_phone": "+49-170-555-0188",
            },
            "travel_supplier_provider_information": {
                "supplier_company_name": "Bavaria Air & Rail",
                "supplier_address": "Marienplatz 5",
                "supplier_city": "Munich",
                "supplier_state": "BY",
                "supplier_postal_code": "80331",
                "supplier_country": "Germany",
                "supplier_contact": "Anna Klein",
                "supplier_phone": "+49-89-555-0199",
                "date_travel_protection_plan_purchased": "2026-08-01",
                "date_of_initial_payment_deposit": "2026-07-29",
                "scheduled_date_of_departure": "2026-11-18",
                "scheduled_date_of_return": "2026-11-26",
                "air_travel_arrangement": "Lufthansa direct",
            },
        },
        {"omit_country_code_first": True},
    ),
    (
        "ho05_minor_17_guardian",
        "Maya Al-Mansoor",
        17,
        "Filing a trip cancellation for my 17-year-old daughter Maya Al-Mansoor. Policy ST-310405.",
        {
            "claimants_information": {
                "account_name_and_policy_number": "SafeTrip / ST-310405",
                "name_of_claimant": "Maya Al-Mansoor",
                "claimant_address": "310 Cedar Blvd",
                "claimant_city": "Ann Arbor",
                "claimant_state": "MI",
                "claimant_postal_code": "48104",
                "claimant_country": "USA",
                "claimant_email_address": "tariq.almansoor@example.com",
                "claimant_home_phone": "+1-734-555-0123",
                "claimant_cell_phone": "+1-734-555-0145",
            },
            "legal_guardian_information": {
                "guardian_full_name": "Tariq Al-Mansoor",
                "guardian_mailing_address": "310 Cedar Blvd",
                "guardian_city": "Ann Arbor",
                "guardian_state": "MI",
                "guardian_postal_code": "48104",
                "guardian_country": "USA",
                "guardian_relationship_to_participant": "Father",
                "guardian_home_phone": "+1-734-555-0123",
                "guardian_cell_phone": "+1-734-555-0145",
                "guardian_email_address": "tariq.almansoor@example.com",
                "legal_guardians_signature": "Tariq Al-Mansoor",
            },
            "travel_supplier_provider_information": {
                "supplier_company_name": "Great Lakes Study Abroad",
                "supplier_address": "100 State St",
                "supplier_city": "Ann Arbor",
                "supplier_state": "MI",
                "supplier_postal_code": "48104",
                "supplier_country": "USA",
                "supplier_contact": "Laura Bell",
                "supplier_phone": "+1-734-555-0177",
                "date_travel_protection_plan_purchased": "2026-07-03",
                "date_of_initial_payment_deposit": "2026-07-01",
                "scheduled_date_of_departure": "2026-12-10",
                "scheduled_date_of_return": "2026-12-22",
                "air_travel_arrangement": "Delta Air Lines",
            },
        },
        {"omit_country_code_first": True, "typo_email_first": "tariq_at_example"},
    ),
    (
        "ho06_australia_solo",
        "Chloe Mitchell",
        27,
        "Hi, Chloe Mitchell canceling Japan trip. Policy ST-310406.",
        {
            "claimants_information": {
                "account_name_and_policy_number": "SafeTrip / ST-310406",
                "name_of_claimant": "Chloe Mitchell",
                "claimant_address": "88 George St",
                "claimant_city": "Sydney",
                "claimant_state": "NSW",
                "claimant_postal_code": "2000",
                "claimant_country": "Australia",
                "claimant_email_address": "chloe.m@example.com.au",
                "claimant_home_phone": "+61-2-5550-0111",
                "claimant_cell_phone": "+61-4-5550-0199",
            },
            "travel_supplier_provider_information": {
                "supplier_company_name": "Pacific Rim Adventures",
                "supplier_address": "42 Pitt St",
                "supplier_city": "Sydney",
                "supplier_state": "NSW",
                "supplier_postal_code": "2000",
                "supplier_country": "Australia",
                "supplier_contact": "Kenji Sato",
                "supplier_phone": "+61-2-5550-0155",
                "date_travel_protection_plan_purchased": "2026-08-11",
                "date_of_initial_payment_deposit": "2026-08-09",
                "scheduled_date_of_departure": "2026-11-22",
                "scheduled_date_of_return": "2026-12-03",
                "air_travel_arrangement": "Qantas direct",
            },
        },
        {"bad_return_date_first": "2026-11-20"},
    ),
]


def _build_raw() -> list[dict]:
    items = []
    for pid, name, age, opening, gt, quirks in _RAW_HELD_OUT:
        items.append({"id": pid, "name": name, "age": age, "opening": opening, "gt": gt, "quirks": quirks})
    # Expand to 12 unseen personas with varied policy numbers & quirks
    for idx, (pid, name, age, _, gt, quirks) in enumerate(_RAW_HELD_OUT, start=7):
        g2 = json.loads(json.dumps(gt))
        pol = f"ST-{310400 + idx}"
        g2["claimants_information"]["account_name_and_policy_number"] = f"SafeTrip / {pol}"
        q2 = dict(quirks)
        if idx % 2 == 1:
            q2["omit_country_code_first"] = True
        items.append({
            "id": f"ho{idx:02d}_{pid.split('_', 1)[1]}_alt",
            "name": name,
            "age": age,
            "opening": f"Trip cancellation for {name} (age {age}), policy {pol}.",
            "gt": g2,
            "quirks": q2,
        })
    return items


def compute_lock_hash() -> str:
    payload = json.dumps(_build_raw(), sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


LOCK_SHA256 = compute_lock_hash()


def load_locked_held_out() -> tuple[list[ClaimantPersona], str]:
    """Verify hash integrity and return the 12 locked held-out personas."""
    actual = compute_lock_hash()
    if actual != LOCK_SHA256:
        raise RuntimeError(f"Held-out test set hash mismatch! expected={LOCK_SHA256} actual={actual}")
    personas = [
        ClaimantPersona(
            persona_id=r["id"],
            name=r["name"],
            age=r["age"],
            opening_message=r["opening"],
            ground_truth=r["gt"],
            quirks=r["quirks"],
        )
        for r in _build_raw()
    ]
    return personas, actual[:12]
