# pilot-assay-forms

Bench data-capture forms for the pilot. Each form is one self-contained HTML
page; submissions go to a Google Sheet through an Apps Script endpoint.

**Index:** https://ktremag.github.io/pilot-assay-forms/

| Form | Live | Source |
| --- | --- | --- |
| Plaque assay | [/plaque/](https://ktremag.github.io/pilot-assay-forms/plaque/) | `plaque/index.html` |
| Transfection | not built yet | — |

## Files

| File | What it is |
| --- | --- |
| `index.html` | Landing page listing the forms. |
| `plaque/index.html` | The plaque assay form. Self-contained; no build step. |
| `Code.gs` | The Apps Script that receives submissions and writes them to the Sheet. |

## How it fits together

A form posts a JSON record to an Apps Script web app, which appends it to the
spreadsheet and saves any images to a Drive folder called
"Plaque assay images", putting their links in the row.

- `Assays` — one row per plate, every field plus eight columns per well.
- `Wells` — the same per-well data in long form, one row per well.

## Changing a form

Edit its `index.html` and commit. GitHub Pages republishes within a minute or
two. The submission address lives in `CONFIG.ENDPOINT` near the top of the file.

## Changing the endpoint

Edit `Code.gs`, paste it into the bound Apps Script project
(Extensions > Apps Script from the spreadsheet), save, then
**Deploy > Manage deployments > edit > New version**. Without a new version the
URL keeps serving the old code.

## Two things worth knowing

**Nothing is lost if the network drops.** A submission the browser cannot send
is queued on the device, the form clears for the next plate, and a
"Retry unsent" button appears. Queued records are also retried when the page is
next opened.

**A record is written once.** Because a form resends anything it did not see
confirmed, a reply lost on the way back would otherwise write the plate twice.
The script keeps a record's `record_id` unique and ignores a repeat, so a retry
is always safe.

## Adding the second form

The two forms will share the plate map, the offline queue, the resend-safe
record IDs, the CSV builders and the styling. That shared runtime is still
inside `plaque/index.html`; it should be lifted into a shared file at the point
the transfection form is written, when the seam between "runtime" and "this
form's schema" is known from two examples rather than guessed from one.
