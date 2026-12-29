Here is exactly where **hillclimbing** fits across all 3:

### 1. Synthetic Filled Form Dataset (Backwards Synthesis)
* **Role:** **Builds the ruler** (not what you hillclimb).
* **How it enables hillclimbing:** You can't hillclimb filled-claim extraction without ground truth, and you can't easily use real patient claims (PHI). Synthesizing filled PDFs from your 0-error HTML + schema gives you a **100% noise-free validation + locked held-out test set** with exact JSON values and field bounding boxes.

### 2. Extracting Incoming *Filled* Forms (Claims / Enrollment / BOLs)
* **Role:** **Primary hillclimbing target.**
* **Fixed Ruler:** Mean Field F1 + Critical-Field Exact Match (`policy_number`, `dates`, `amounts`) + BBox IoU, plus guardrails (no invented values, latency/cost cap).
* **What hillclimbing improves (harness code, not just prompts):**
  * **Geometry & preprocessing:** Auto-deskewing scanned/photocopied claims, snapping field boxes to printed rules, tuning crop margins so handwriting/typed text isn't clipped.
  * **Deterministic post-processing & retries:** Cross-field checks (`departure_date < return_date`, phone/ZIP formatting, conditional `legal_guardian` checks) that trigger targeted re-crops only on fields that fail validation.
  * **Model routing / cost:** Climbing a cheap local/9B model + harness up to match a frontier VLM (your `dataflywheel` pattern).

### 3. Agentic Form Filling (Chat → Completed PDF)
* **Role:** **Behavioral hillclimbing** (just like your `search_evals/loop.py`).
* **Fixed Ruler:** Simulated messy user conversations (missing details, typos, under-18 claimants, non-US addresses) graded deterministically on **schema completeness, zero hallucinated fields, and valid types/conditions**.
* **What hillclimbing improves:** Conditional-field rules (e.g., triggering `legal_guardian_information` when age < 18), validation error messages, and follow-up question logic.

**In short:** **#1 creates the ruler**, and **#2 and #3 are the hills you climb** against it.
