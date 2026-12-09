# pilot-assay-forms

Bench data-capture forms for the pilot. Each form is one self-contained HTML
page; submissions go to a Google Sheet through an Apps Script endpoint.

**Index:** https://ktremag.github.io/pilot-assay-forms/

| Form | Live | Source |
| --- | --- | --- |
| Plaque assay | [/plaque/](https://ktremag.github.io/pilot-assay-forms/plaque/) | `plaque/index.html` |
| Transfection & virus rescue | [/transfection/](https://ktremag.github.io/pilot-assay-forms/transfection/) | `transfection/index.html` |
| Minigenome replication assay | [/minigenome/](https://ktremag.github.io/pilot-assay-forms/minigenome/) | `minigenome/index.html` |

## Files

| File | What it is |
| --- | --- |
| `index.html` | Landing page listing the forms. |
| `plaque/index.html` | The plaque assay form. Self-contained; no build step. |
| `transfection/index.html` | The transfection / virus rescue form (one record per rescue attempt, all harvest timepoints). Self-contained; no build step. |
| `minigenome/index.html` | The minigenome replication assay form (condition panel on a 96-well map, a luminescence reading per well, paste-import from the reader export). Self-contained; no build step. |
| `Code.gs` | The Apps Script that receives submissions from all three forms and writes them to the Sheet. |

## How it fits together

A form posts a JSON record to an Apps Script web app, which appends it to the
spreadsheet and saves any images to a per-form Drive folder, putting their
links in the row. The three forms share one endpoint; each record carries a
`form_type` that routes it.

- Plaque: `Plaque Assays` — one row per plate, every field plus eight columns per
  well; `Plaque Assay Wells` — the same per-well data in long form, one row per well;
  images in "Plaque assay images".
- Transfection: `PR8 Transfections` — one row per rescue attempt; images in
  "Transfection images".
- Minigenome: `Minigenome Assays` — one row per plate; `Minigenome Readings` —
  one row per well, with its condition and luminescence; images and the plate
  reader export in "Minigenome images", the export's link in the row.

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

## The shared runtime, and lifting it out

The three forms share the offline queue, the resend-safe record IDs, the CSV
builders and the styling. That shared runtime is currently duplicated, one
copy inside each form's `index.html` — fix things in all three. The lift
into a shared file is overdue: with three forms the seam between "runtime"
and "this form's schema" is well established, and every fix now has to be
made three times.
