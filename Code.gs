/**
 * Plaque Assay Record — submission endpoint.
 *
 * Setup
 *  1. Make a blank Google Sheet. Extensions > Apps Script.
 *  2. Delete whatever is there, paste this file, save.
 *  3. Deploy > New deployment > type "Web app".
 *       Execute as:      Me
 *       Who has access:  Anyone
 *     Deploy, authorise when asked, copy the /exec web app URL.
 *  4. Paste that URL into CONFIG.ENDPOINT at the top of index.html.
 *
 * Re-deploy note: after editing this file, use Deploy > Manage deployments >
 * edit > New version, or the URL keeps serving the old code.
 */

var IMAGE_FOLDER = 'Plaque assay images';

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) throw new Error('empty request');
    var p = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActive();

    var img = saveImages_(p);
    var cols = (p.assay && p.assay.columns || []).concat(['image_pre_url', 'image_post_url']);
    var vals = (p.assay && p.assay.values || []).concat([img.pre, img.post]);
    appendRow_(ss, 'Assays', cols, vals);

    var w = p.wells || {};
    (w.rows || []).forEach(function (row) { appendRow_(ss, 'Wells', w.columns || [], row); });

    return json_({ ok: true, record_id: p.record_id || '' });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet() {
  return json_({ ok: true, message: 'Plaque assay endpoint is live. Records are posted here.' });
}

/** Append a row, widening the header when the form gains a column. */
function appendRow_(ss, name, cols, vals) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  var width = sh.getLastColumn();
  var header = (sh.getLastRow() > 0 && width > 0)
    ? sh.getRange(1, 1, 1, width).getValues()[0].map(String)
    : [];
  var grew = header.length === 0;
  cols.forEach(function (c) { if (header.indexOf(String(c)) < 0) { header.push(String(c)); grew = true; } });
  if (grew) {
    sh.getRange(1, 1, 1, header.length).setValues([header]);
    sh.setFrozenRows(1);
  }
  var row = [];
  for (var i = 0; i < header.length; i++) row.push('');
  cols.forEach(function (c, i) {
    var at = header.indexOf(String(c));
    if (at >= 0) row[at] = (vals[i] === undefined || vals[i] === null) ? '' : vals[i];
  });
  sh.appendRow(row);
}

/** Write the two images to Drive, return their links. */
function saveImages_(p) {
  var out = { pre: '', post: '' };
  var images = p.images || {};
  if (!images.pre && !images.post) return out;
  var folder = folder_(IMAGE_FOLDER);
  ['pre', 'post'].forEach(function (k) {
    var im = images[k];
    if (!im || !im.dataUrl) return;
    var m = /^data:([^;]+);base64,(.*)$/.exec(im.dataUrl);
    if (!m) return;
    try {
      var blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1],
        (p.record_id || 'plate') + '-' + k + '.jpg');
      out[k] = folder.createFile(blob).getUrl();
    } catch (err) {
      out[k] = 'upload failed: ' + String(err && err.message || err);
    }
  });
  return out;
}

function folder_(name) {
  var it = DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : DriveApp.createFolder(name);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}
