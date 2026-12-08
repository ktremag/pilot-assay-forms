# plaque-assay-form

Bench data-capture form for plaque assays. Submissions go to a Google Sheet.

**Live form:** https://ktremag.github.io/plaque-assay-form/

One record per plate: run details, cell seeding, infection, overlay, incubation,
staining, a plate map with per-well dilutions and counts, free-text notes, and
two optional plate images. The titer in PFU/mL is calculated from the map.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The whole form. Self-contained; no build step. |
| `Code.gs` | The Apps Script that receives submissions and writes them to the Sheet. |

## How it fits together

The page posts a JSON record to an Apps Script web app, which appends it to the
spreadsheet and saves the two images to a Drive folder called
"Plaque assay images", putting their links in the row.

- `Assays` — one row per plate, every field plus eight columns per well.
- `Wells` — the same per-well data in long form, one row per well.

## Changing the form

Edit `index.html` and commit. GitHub Pages republishes within a minute or two.
The submission address lives in `CONFIG.ENDPOINT` near the top of the file.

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

**A record is written once.** Because the form resends anything it did not see
confirmed, a reply lost on the way back would otherwise write the plate twice.
The script keeps a record's `record_id` unique and ignores a repeat, so a retry
is always safe.
