Analyzed fillable-forms.md:L1-33
Ran inspect fillable-forms.json and plan_united form inventory
Ran inspect plan_united scan.db schema for forms
Ran compile master index of all form PDF paths in /Users/dc/united · Exited with code 1
Ran compile master index of all form PDF paths in /Users/dc/united

Compiled all **220 unique form PDF addresses** in `/Users/dc/united` without copying any PDF data:

### Index Files Created (Paths + Geometry Metadata Only)
* [united_forms_paths.txt](file:///Users/dc/hillclimbing/united_forms_paths.txt) — Plain list of all **220** verified absolute PDF paths (one per line).
* [united_forms_index.csv](file:///Users/dc/hillclimbing/united_forms_index.csv) — Spreadsheet with `path`, `sources_str`, `pages_scanned`, `interactive_widgets`, `grids`, `drawings`, `avg_grid_area`, `has_xfa`.
* [united_forms_index.json](file:///Users/dc/hillclimbing/united_forms_index.json) — Same index in JSON, sorted with ruled/widget forms first.

### Breakdown of the 220 Form PDFs
* **93 forms** with detected ruled grids (`grids > 0`) — direct fit for the coarse-rows → 2D ruling-line cell discovery method.
* **104 forms** with native PDF interactive widgets (`widgets > 0`) — **huge bonus:** PyMuPDF can read every widget's exact `(field_name, [x0, y0, x1, y1])` straight out of the PDF as **free ground truth** without manual labeling.
* **161 forms** matched by filename (`*form*`), **2** XFA forms (`TX-EVV-Rights-Responsibilities-Form-EN/ES.pdf`).

### Top Ruled + Interactive Real Form Candidates
| Grids | Widgets | Pages | Form PDF |
|---:|---:|---:|---|
| 9 | 756 | 16 | `IM-1SSL-Fillable-Secured-6-24-21.pdf` |
| 9 | 715 | 8 | `f720.pdf` |
| 10 | 125 | 8 | `CA-SignatureValue-dental-V160-brochure-and-enrollment-form.pdf` |
| 10 | 120 | 7 | `DE101andDE202.pdf` |
| 4 | 111 | 3 | `SFT-MBR-Claims-TC-Trip-Cancellation-Claim-Form.pdf` |
| 3 | 111 | 3 | `SFT-MBR-Claims-TM-Travel-Medical-Expense-Claim-Form.pdf` |
| 5 | 104 | 4 | `SFT-MBR-Claims-TI-Trip-Interruption-Claim-Form.pdf` |
| 1 | 106 | 2 | `FL-Maternity-FTS-Form-EN.pdf` |
| 1 | 105 | 4 | `Disabled-Dependent-Child-Certification-Form-Fillable.pdf` |

Want to pick a few of these (e.g., the 3–4 page SafeTrip Claim Forms or `f720.pdf`) and run our coarse-rows → 2D cell-discovery hillclimber against their native PDF widget bounding boxes?
