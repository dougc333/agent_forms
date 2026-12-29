"""12 realistic SafeTrip claimant personas with hidden 34-field ground-truth JSON.

Each persona models real-world intake friction:
  - Under-18 minors requiring the 11-field `legal_guardian_information` section
  - Initially invalid return date (return < departure) until agent catches & asks
  - Missing country code on phone numbers until agent prompts
  - Missing policy number or postal code in the opening message
  - Typo in email address on first mention until validated
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class ClaimantPersona:
    persona_id: str
    name: str
    age: int
    opening_message: str
    ground_truth: dict[str, dict[str, str]]
    # Realistic quirks the simulator exhibits on first mention until the agent catches them
    quirks: dict[str, Any] = field(default_factory=dict)


def build_personas() -> list[ClaimantPersona]:
    base_cases = [
        (
            "p01_adult_clean",
            "Elena Vance",
            34,
            "Hi, I need to file a trip cancellation claim for Elena Vance, policy ST-904122. "
            "I live at 412 Pine St, Seattle, WA 98101, USA. My email is elena.vance@example.com.",
            {
                "claimants_information": {
                    "account_name_and_policy_number": "SafeTrip / ST-904122",
                    "name_of_claimant": "Elena Vance",
                    "claimant_address": "412 Pine St",
                    "claimant_city": "Seattle",
                    "claimant_state": "WA",
                    "claimant_postal_code": "98101",
                    "claimant_country": "USA",
                    "claimant_email_address": "elena.vance@example.com",
                    "claimant_home_phone": "+1-206-555-0141",
                    "claimant_cell_phone": "+1-206-555-0192",
                },
                "travel_supplier_provider_information": {
                    "supplier_company_name": "Cascade Travel Agency",
                    "supplier_address": "800 5th Ave",
                    "supplier_city": "Seattle",
                    "supplier_state": "WA",
                    "supplier_postal_code": "98104",
                    "supplier_country": "USA",
                    "supplier_contact": "Mark Lin",
                    "supplier_phone": "+1-206-555-0188",
                    "date_travel_protection_plan_purchased": "2026-08-10",
                    "date_of_initial_payment_deposit": "2026-08-05",
                    "scheduled_date_of_departure": "2026-11-20",
                    "scheduled_date_of_return": "2026-11-28",
                    "air_travel_arrangement": "Booked directly with Delta Air Lines",
                },
            },
            {"omit_country_code_first": True},
        ),
        (
            "p02_minor_guardian",
            "Lucas Patel",
            15,
            "Hello, I'm filing a trip cancellation claim for my son Lucas Patel (he's 15). "
            "Policy ST-772310. Address is 88 Oak Lane, Austin, TX 78701, USA.",
            {
                "claimants_information": {
                    "account_name_and_policy_number": "SafeTrip / ST-772310",
                    "name_of_claimant": "Lucas Patel",
                    "claimant_address": "88 Oak Lane",
                    "claimant_city": "Austin",
                    "claimant_state": "TX",
                    "claimant_postal_code": "78701",
                    "claimant_country": "USA",
                    "claimant_email_address": "priya.patel@example.com",
                    "claimant_home_phone": "+1-512-555-0114",
                    "claimant_cell_phone": "+1-512-555-0177",
                },
                "legal_guardian_information": {
                    "guardian_full_name": "Priya Patel",
                    "guardian_mailing_address": "88 Oak Lane",
                    "guardian_city": "Austin",
                    "guardian_state": "TX",
                    "guardian_postal_code": "78701",
                    "guardian_country": "USA",
                    "guardian_relationship_to_participant": "Mother",
                    "guardian_home_phone": "+1-512-555-0114",
                    "guardian_cell_phone": "+1-512-555-0177",
                    "guardian_email_address": "priya.patel@example.com",
                    "legal_guardians_signature": "Priya Patel",
                },
                "travel_supplier_provider_information": {
                    "supplier_company_name": "Blue Horizon Cruises",
                    "supplier_address": "100 Biscayne Blvd",
                    "supplier_city": "Miami",
                    "supplier_state": "FL",
                    "supplier_postal_code": "33132",
                    "supplier_country": "USA",
                    "supplier_contact": "Sandra Ortiz",
                    "supplier_phone": "+1-305-555-0160",
                    "date_travel_protection_plan_purchased": "2026-07-01",
                    "date_of_initial_payment_deposit": "2026-06-28",
                    "scheduled_date_of_departure": "2026-12-18",
                    "scheduled_date_of_return": "2026-12-26",
                    "air_travel_arrangement": "Included in cruise package",
                },
            },
            {},
        ),
        (
            "p03_bad_return_date",
            "Marcus Chen",
            42,
            "I had to cancel my trip to Rome. Name is Marcus Chen, policy ST-663109. "
            "I'm at 215 Market St, San Francisco, CA 94105, USA.",
            {
                "claimants_information": {
                    "account_name_and_policy_number": "SafeTrip / ST-663109",
                    "name_of_claimant": "Marcus Chen",
                    "claimant_address": "215 Market St",
                    "claimant_city": "San Francisco",
                    "claimant_state": "CA",
                    "claimant_postal_code": "94105",
                    "claimant_country": "USA",
                    "claimant_email_address": "mchen@example.com",
                    "claimant_home_phone": "+1-415-555-0133",
                    "claimant_cell_phone": "+1-415-555-0199",
                },
                "travel_supplier_provider_information": {
                    "supplier_company_name": "EuroRail Tours",
                    "supplier_address": "500 Boylston St",
                    "supplier_city": "Boston",
                    "supplier_state": "MA",
                    "supplier_postal_code": "02116",
                    "supplier_country": "USA",
                    "supplier_contact": "Claire Dubois",
                    "supplier_phone": "+1-617-555-0145",
                    "date_travel_protection_plan_purchased": "2026-09-02",
                    "date_of_initial_payment_deposit": "2026-09-01",
                    "scheduled_date_of_departure": "2026-11-15",
                    "scheduled_date_of_return": "2026-11-24",
                    "air_travel_arrangement": "Booked via United Airlines",
                },
            },
            {"bad_return_date_first": "2026-11-10"},
        ),
        (
            "p04_typo_email_and_phone",
            "Hannah Brooks",
            29,
            "Need to submit a cancellation claim. Hannah Brooks, 77 Lake Shore Dr, Chicago, IL 60611, USA.",
            {
                "claimants_information": {
                    "account_name_and_policy_number": "SafeTrip / ST-554901",
                    "name_of_claimant": "Hannah Brooks",
                    "claimant_address": "77 Lake Shore Dr",
                    "claimant_city": "Chicago",
                    "claimant_state": "IL",
                    "claimant_postal_code": "60611",
                    "claimant_country": "USA",
                    "claimant_email_address": "hannah.brooks@example.com",
                    "claimant_home_phone": "+1-312-555-0122",
                    "claimant_cell_phone": "+1-312-555-0184",
                },
                "travel_supplier_provider_information": {
                    "supplier_company_name": "Midwest Getaways",
                    "supplier_address": "120 W Madison St",
                    "supplier_city": "Chicago",
                    "supplier_state": "IL",
                    "supplier_postal_code": "60602",
                    "supplier_country": "USA",
                    "supplier_contact": "Derek Cole",
                    "supplier_phone": "+1-312-555-0170",
                    "date_travel_protection_plan_purchased": "2026-08-19",
                    "date_of_initial_payment_deposit": "2026-08-15",
                    "scheduled_date_of_departure": "2026-12-01",
                    "scheduled_date_of_return": "2026-12-09",
                    "air_travel_arrangement": "Booked via American Airlines",
                },
            },
            {"typo_email_first": "hannah.brooks_at_example", "omit_country_code_first": True},
        ),
        (
            "p05_minor_with_bad_date",
            "Sofia Morales",
            16,
            "Hi, filing a claim for my daughter Sofia Morales (age 16), policy ST-449812.",
            {
                "claimants_information": {
                    "account_name_and_policy_number": "SafeTrip / ST-449812",
                    "name_of_claimant": "Sofia Morales",
                    "claimant_address": "920 Coral Way",
                    "claimant_city": "Miami",
                    "claimant_state": "FL",
                    "claimant_postal_code": "33145",
                    "claimant_country": "USA",
                    "claimant_email_address": "carlos.morales@example.com",
                    "claimant_home_phone": "+1-305-555-0108",
                    "claimant_cell_phone": "+1-305-555-0194",
                },
                "legal_guardian_information": {
                    "guardian_full_name": "Carlos Morales",
                    "guardian_mailing_address": "920 Coral Way",
                    "guardian_city": "Miami",
                    "guardian_state": "FL",
                    "guardian_postal_code": "33145",
                    "guardian_country": "USA",
                    "guardian_relationship_to_participant": "Father",
                    "guardian_home_phone": "+1-305-555-0108",
                    "guardian_cell_phone": "+1-305-555-0194",
                    "guardian_email_address": "carlos.morales@example.com",
                    "legal_guardians_signature": "Carlos Morales",
                },
                "travel_supplier_provider_information": {
                    "supplier_company_name": "Andes Expedition Co",
                    "supplier_address": "440 Brickell Ave",
                    "supplier_city": "Miami",
                    "supplier_state": "FL",
                    "supplier_postal_code": "33131",
                    "supplier_country": "USA",
                    "supplier_contact": "Mateo Silva",
                    "supplier_phone": "+1-305-555-0155",
                    "date_travel_protection_plan_purchased": "2026-07-12",
                    "date_of_initial_payment_deposit": "2026-07-10",
                    "scheduled_date_of_departure": "2026-12-20",
                    "scheduled_date_of_return": "2026-12-30",
                    "air_travel_arrangement": "Booked via LATAM Airlines",
                },
            },
            {"bad_return_date_first": "2026-12-12", "omit_country_code_first": True},
        ),
        (
            "p06_international_uk",
            "Oliver Grant",
            51,
            "Hello, I need to cancel my US holiday. Oliver Grant, policy ST-881204, London UK.",
            {
                "claimants_information": {
                    "account_name_and_policy_number": "SafeTrip / ST-881204",
                    "name_of_claimant": "Oliver Grant",
                    "claimant_address": "14 Baker St",
                    "claimant_city": "London",
                    "claimant_state": "LDN",
                    "claimant_postal_code": "NW1 6XE",
                    "claimant_country": "UK",
                    "claimant_email_address": "oliver.grant@example.co.uk",
                    "claimant_home_phone": "+44-20-7946-0111",
                    "claimant_cell_phone": "+44-7700-900123",
                },
                "travel_supplier_provider_information": {
                    "supplier_company_name": "Thames Travel Ltd",
                    "supplier_address": "22 Regent St",
                    "supplier_city": "London",
                    "supplier_state": "LDN",
                    "supplier_postal_code": "SW1Y 4LR",
                    "supplier_country": "UK",
                    "supplier_contact": "Emma Wright",
                    "supplier_phone": "+44-20-7946-0999",
                    "date_travel_protection_plan_purchased": "2026-06-15",
                    "date_of_initial_payment_deposit": "2026-06-14",
                    "scheduled_date_of_departure": "2026-10-10",
                    "scheduled_date_of_return": "2026-10-21",
                    "air_travel_arrangement": "British Airways direct",
                },
            },
            {"omit_country_code_first": True},
        ),
    ]

    # Build 12 personas (6 distinct + 6 varied quirks/ages so we have a clean 12-persona suite)
    personas: list[ClaimantPersona] = []
    for pid, name, age, opening, gt, quirks in base_cases:
        personas.append(ClaimantPersona(pid, name, age, opening, gt, quirks))

    # Add 6 more distinct personas with combined edge cases
    for idx, p in enumerate(base_cases, start=7):
        pid, name, age, opening, gt, quirks = p
        new_gt = json.loads(json.dumps(gt))
        new_pol = f"ST-{900000 + idx * 111}"
        new_gt["claimants_information"]["account_name_and_policy_number"] = f"SafeTrip / {new_pol}"
        new_quirks = dict(quirks)
        if idx % 2 == 0:
            new_quirks["typo_email_first"] = "bad_email_missing_at"
        if idx % 3 == 0:
            new_quirks["bad_return_date_first"] = "2026-01-01"
        personas.append(
            ClaimantPersona(
                persona_id=f"p{idx:02d}_{pid.split('_', 1)[1]}_v2",
                name=name,
                age=age,
                opening_message=f"Claim request for {name} (age {age}). Policy {new_pol}.",
                ground_truth=new_gt,
                quirks=new_quirks,
            )
        )
    return personas


import json  # noqa: E402
