

united_forms_paths.txt — Plain list of all 220 verified absolute PDF paths (one per line).
united_forms_index.csv — Spreadsheet with path, sources_str, pages_scanned, interactive_widgets, grids, drawings, avg_grid_area, has_xfa.
united_forms_index.json — Same index in JSON, sorted with ruled/widget forms first.





93 forms with detected ruled grids (grids > 0) — direct fit for the coarse-rows → 2D ruling-line cell discovery method.
104 forms with native PDF interactive widgets (widgets > 0) — huge bonus: PyMuPDF can read every widget's exact (field_name, [x0, y0, x1, y1]) straight out of the PDF as free ground truth without manual labeling.
161 forms matched by filename (*form*), 2 XFA forms (TX-EVV-Rights-Responsibilities-Form-EN/ES.pdf).

