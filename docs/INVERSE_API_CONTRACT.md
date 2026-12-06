# Inverse Fractal Design — API contract

All masks travel as PNG data URLs (`data:image/png;base64,...`), greyscale; a pixel
is **inside** when its value is > 127. Maximum mask side: 512 px.
`view` = `{center_x, center_y, span, rotation}` — the same viewport convention as
`/api/render` (span = visible width, imaginary axis up). The mask covers exactly
that viewport, so a mask edited on top of a Studio render is aligned with it.

## GET /api/inverse/catalog
```json
{
  "families": [{"id": "julia", "name": ["Жюлиа", "Julia"], "formula": "z² + c",
                "params": [{"name": "c_re", "lo": -2, "hi": 0.6}, {"name": "c_im", "lo": -1.2, "hi": 1.2}],
                "complexity": 2}],
  "methods": ["multilevel", "differential_evolution", "random"],
  "defaults": {"families": ["julia"], "method": "multilevel", "budget": 1500, "seed": 42,
               "resolution": 96, "weights": {"roi": 4, "protected": 4, "global": 1, "complexity": 0.01},
               "align": "none", "top_k": 6}
}
```

## POST /api/inverse/mask/from-params
Body `{params: FractalParams (partial), width, height}` →
`{mask: dataURL, width, height, coverage}` (coverage = fraction of inside pixels).
Inside = not escaped within `max_iter` for escape-time families, the set itself for
mask families (Sierpinski, carpet …), basin of root 1 for Newton is **not** supported (422).

## POST /api/inverse/mask/from-image (multipart)
Fields: `file`, `width`, `height`, `mode` (`otsu` | `threshold`), `threshold` (0..1),
`invert` (bool) → same response as above. The image is letter-boxed into width×height.

## POST /api/inverse/evaluate
Body `{target, roi?, protected?, view, params, weights?}` →
`{metrics, mask, diff, loss}` — compares the mask of `params` (rendered in `view`
at the target's resolution) with the target.

## POST /api/inverse/jobs
Body:
```json
{"target": "data:...", "roi": null, "protected": null,
 "view": {"center_x": 0, "center_y": 0, "span": 3.2, "rotation": 0},
 "base": {"max_iter": 200, "escape_radius": 4},
 "families": ["julia"], "method": "multilevel", "budget": 1500, "seed": 42,
 "resolution": 96, "weights": {"roi": 4, "protected": 4, "global": 1, "complexity": 0.01},
 "align": "none", "start": null, "local_radius": null, "top_k": 6}
```
Returns a Job (`/api/jobs/{id}` for progress/result, `DELETE /api/jobs/{id}` cancels).
Result:
```json
{"candidates": [{"rank": 1, "family": "julia", "params": {"fractal": "julia", "c_re": -0.4, "...": 0},
                 "free": {"c_re": -0.4, "c_im": 0.6},
                 "formula": "z ↦ z² + c,  c = −0.4000 + 0.6000i",
                 "loss": 0.012, "complexity": 2,
                 "metrics": {"iou": 0.97, "dice": 0.98, "pixel_accuracy": 0.99, "normalized_error": 0.01,
                             "boundary_mean_px": 0.4, "boundary_hd95_px": 1.0, "ssim": 0.95,
                             "roi_error": null, "outside_error": null, "protected_error": null},
                 "mask": "data:...", "diff": "data:...", "ambiguous_with": [2]}],
 "baseline": {"method": "random", "best_loss": 0.08, "best_metrics": {}, "evaluations": 1500},
 "trace": [{"evals": 100, "best_loss": 0.3}],
 "evaluations": 1500, "elapsed_s": 3.2, "seed": 42, "method": "multilevel", "resolution": 96,
 "families": ["julia"], "engine": "numba", "engine_version": "ffengine-1.0.0",
 "algorithm": {"name": "inverse-search", "version": "1.1", "method": "multilevel"},
 "reachable": true,
 "notes": ["..."], "notes_i18n": [{"code": "note_unreachable", "params": {"iou": 0.80, "limit": 0.9},
                                   "text": {"ru": "Цель недостижима …", "en": "The target is not reachable …"}}],
 "ambiguity": "…or null",
 "ambiguity_i18n": {"parts": [{"code": "note_ambiguous", "params": {"ranks": "1, 2"}, "text": {"ru": "…", "en": "…"}}],
                    "text": {"ru": "…", "en": "…"}}}
```

### Bilingual notes (`notes_i18n`, `ambiguity_i18n`)
`notes` (Russian strings) and `ambiguity` (Russian string or `null`) are kept unchanged for
compatibility. New clients should read:

* `notes_i18n` — list of `{code, params, text: {ru, en}}`, one entry per element of `notes`
  in the same order (`notes[i] == notes_i18n[i].text.ru`);
* `ambiguity_i18n` — `null` or `{parts: [note…], text: {ru, en}}`, where `text.ru == ambiguity`.

`code` is a key of `backend/messages/science.py`; `params` are the values substituted into the
template (numbers are raw floats, e.g. `iou`, `error` as a fraction). Codes used in results:
`note_unreachable {iou, limit}`, `note_roi_not_reproduced {error}`, `note_protected_changed {error}`,
`note_beats_baseline {loss, baseline}`, `note_not_beats_baseline {loss, baseline}`,
`note_ambiguous {ranks}`, `note_mirror_pair`, and in Formula Discovery
`note_templates_equivalent {formulas}`, `note_no_template {iou}`, `note_descriptive`.

### Algorithm version
`algorithm.version` identifies the search procedure; it changes whenever the result for a fixed
seed can change. `1.0` — Sobol → Nelder–Mead → polishing on the regular loss; `1.1` — the
polishing additionally uses the escape-time hinge when the mask IoU of the most promising basin at
the target resolution is below 0.90 (docs/INVERSE_FRACTAL_DESIGN.md). Saved experiments store
`algorithm` and `engine_version` of their result (`null` for results computed before versioning)
and `saved_with` (the version of the server that saved them); the candidates CSV ends with the
columns `algorithm,engine_version`.

### Errors
Every 4xx error of these endpoints is `{"code", "detail", "params"}`; `detail` is localised by
`Accept-Language` (Russian unless the client prefers English). Codes are listed in
`backend/messages/science.py` (`inv_*` for inverse search and masks, `res_*` for research).
`diff` colours: both = `#22d3ee` (cyan), target only (missing) = `#d946ef` (magenta),
candidate only (extra) = `#f59e0b` (amber), neither = `#0b0d12`; protected-area pixels are
outlined in white, ROI is tinted.

## Experiments
- `POST /api/inverse/experiments` `{name, target, roi, protected, view, settings, result}` → `{id, ...summary}`
- `GET /api/inverse/experiments` → list of summaries `{id, name, created, best_family, best_iou}`
- `GET /api/inverse/experiments/{id}` → the full stored document
- `DELETE /api/inverse/experiments/{id}`
- `GET /api/inverse/experiments/{id}/csv` → candidates as CSV

## Benchmarks
`POST /api/inverse/benchmarks/jobs {"quick": false}` → Job; result
`{criteria, experiments: [{id, title, truth, recovered, param_error, iou, success, criterion,
evaluations, elapsed_s, baseline}], summary}`.

## Formula Discovery
`POST /api/inverse/discover/jobs`
```json
{"target": "data:...", "view": {...}, "base": {"max_iter": 200, "escape_radius": 4},
 "families": null, "budget_per_family": 800, "seed": 42, "resolution": 64,
 "complexity_weight": 0.01, "tolerance": 0.01, "align": "none"}
```
`families: null` → `catalog.discovery_families`. Job result:
```json
{"ranking": [{"rank": 1, "family": "julia", "name": ["…","…"], "template": "z ↦ z² + c",
              "complexity": 2, "loss": 0.07, "score": 0.09, "formula": "…", "free": {}, "params": {},
              "metrics": {}, "mask": "data:…", "diff": "data:…", "equivalent": true,
              "alternatives_within_family": ["…"], "evaluations": 800, "elapsed_s": 1.2}],
 "best": "julia", "equivalent": ["julia"], "notes": ["…"], "notes_i18n": [{"code": "note_descriptive", "params": {},
 "text": {"ru": "…", "en": "…"}}], "algorithm": {"name": "formula-discovery", "version": "1.1",
 "search": {"name": "inverse-search", "version": "1.1"}}, "complexity_weight": 0.01,
 "tolerance": 0.01, "seed": 42, "budget_per_family": 800, "resolution": 64, "elapsed_s": 9.1}
```
