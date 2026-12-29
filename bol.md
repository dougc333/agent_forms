Analyzed layout.json:L1-120
Created pyproject.toml
Created generate_bol_variants.py
Created score_all.py
Ran sync bol-variants uv environment
Ran generate 10 BOL variants and run geometry scorer

Generated all 10 Bill of Lading PDF variants; waiting a couple seconds for `score_all.py` to finish running `bill_of_lading_geometry.py` across all 10.

Generated all **10 Bill of Lading variants** under `/Users/dc/hillclimbing/bol-variants/variants/` and verified them against `/Users/dc/geha/document_ingestion_workflow/bill_of_lading_geometry.py`!

### What Was Created
* [generate_bol_variants.py](file:///Users/dc/hillclimbing/bol-variants/generate_bol_variants.py) — Backwards-synthesis generator (JSON data first → vector PDF second → exact pixel `schema.json` + LLM-jittered `perturbed_schema.json` + `ground_truth.json`).
* [score_all.py](file:///Users/dc/hillclimbing/bol-variants/score_all.py) — Deterministic scorer running `bill_of_lading_geometry.build_report()` across all 10 variants.
* [manifest.json](file:///Users/dc/hillclimbing/bol-variants/variants/manifest.json) — Index of all 10 variants (`bol_01` through `bol_10`).

---

### Baseline Scores (Already Exposes a Real Detector Bug!)

#### 1. Oracle Exact Schema (Detector Ceiling = **90.8%**)
9 of 10 variants score **100% OK** (`0.4–0.7px` mean offset, `0 OFF`), proving the backwards-synthesis boxes are pixel-exact — **and `bol_03_faint_gray_rules` scores `0 / 101 OK` (`101 NoLn`)** because `DARK = 110` in `bill_of_lading_geometry.py` misses gray rules!

| Variant | Edges | OK | OFF | NoLn | MeanOff | MaxOff |
|---|---:|---:|---:|---:|---:|---:|
| `bol_01_classic_us_letter` | 101 | 101 | 0 | 0 | 0.4px | 1.0px |
| `bol_02_a4_wide_left_5col` | 108 | 108 | 0 | 0 | 0.6px | 1.5px |
| **`bol_03_faint_gray_rules`** | **101** | **0** | **0** | **101** | — | — |
| `bol_04_heavy_outer_thin_inner` | 119 | 119 | 0 | 0 | 0.5px | 1.0px |
| `bol_05_dense_5col_4rows` | 130 | 130 | 0 | 0 | 0.5px | 1.0px |
| `bol_06_asymmetric_splits` | 101 | 101 | 0 | 0 | 0.4px | 1.0px |
| `bol_07_compact_header_tall_cargo` | 119 | 119 | 0 | 0 | 0.7px | 1.5px |
| `bol_08_shaded_headers` | 101 | 101 | 0 | 0 | 0.5px | 1.5px |
| `bol_09_scanned_noise` | 101 | 101 | 0 | 0 | 0.5px | 1.0px |
| `bol_10_narrow_ref_cells` | 111 | 111 | 0 | 0 | 0.5px | 1.0px |
| **TOTAL** | **1,092** | **991** | **0** | **101** | **OK: 90.8%** | — |

#### 2. Perturbed Schema (Auto-Snapping Hillclimb Baseline = **27.0%**)
* **TOTAL:** **425 / 1,573 OK (27.0%)**, **1,000 OFF** (`8.1–13.3px` mean offset, up to `40.0px` max), **148 NoLn**.

---

### Now You Have a Real Code/BBox Hill to Climb (`27.0% → 100.0%`, Zero LLM Calls)
1. **Fix `bill_of_lading_geometry.py` (`90.8% → 100%` oracle ceiling):** Replace fixed `DARK = 110` with adaptive/higher threshold so faint gray rules (`bol_03`) are detected.
2. **Build an auto-snapper (`27.0% → ~100%` perturbed OK rate):** Snap every misplaced block/cell edge in `perturbed_schema.json` onto the detected ruling lines (`found` from `check_edge`), driving `OFF: 1,000 → 0` and `MeanOff: ~11px → < 1px`.

Want me to run that 2-step code/bbox hillclimb right now and show the before/after visual overlays?
