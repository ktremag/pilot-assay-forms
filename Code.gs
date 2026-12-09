/**
 * Assay form submission endpoint — plaque assay and transfection/rescue.
 *
 * Setup
 *  1. Make a blank Google Sheet. Extensions > Apps Script.
 *  2. Delete whatever is there, paste this file, save.
 *  3. Deploy > New deployment > type "Web app".
 *       Execute as:      Me
 *       Who has access:  Anyone
 *     Deploy, authorise when asked, copy the /exec web app URL.
 *  4. Paste that URL into CONFIG.ENDPOINT at the top of each form's
 *     index.html (plaque and transfection share one endpoint).
 *
 * Routing: each record carries a form_type ("plaque" by default,
 * "transfection" for the rescue form, "minigenome" for the replication
 * assay). Each form has its own sheet, its own Drive folder for images, and
 * optionally a second sheet holding one row per well.
 *
 * Re-deploy note: after editing this file, use Deploy > Manage deployments >
 * edit > New version, or the URL keeps serving the old code.
 */

var FORMS = {
  plaque: {
    sheet: 'Plaque Assays', folder: 'Plaque assay images', images: ['pre', 'post'],
    rows: 'wells', rowsSheet: 'Plaque Assay Wells'
  },
  transfection: {
    sheet: 'PR8 Transfections', folder: 'Transfection images', images: ['pre', 'preh', 'lfr', 'lfn']
  },
  minigenome: {
    sheet: 'Minigenome Assays', folder: 'Minigenome images', images: ['pre', 'mch', 'preh'],
    rows: 'readings', rowsSheet: 'Minigenome Readings', rawFile: true
  }
};

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    if (!e || !e.postData || !e.postData.contents) throw new Error('empty request');
    var p = JSON.parse(e.postData.contents);
    var cfg = FORMS[p.form_type] || FORMS.plaque;
    lock.waitLock(25000);
    var ss = SpreadsheetApp.getActive();

    /* The form resends a record whenever it did not see a confirmation, so a
       reply lost on the way back would otherwise write the record twice. Each
       record_id is written once and only once. */
    if (p.record_id && alreadyRecorded_(ss, p.record_id, cfg.sheet)) {
      return json_({ ok: true, record_id: p.record_id, duplicate: true });
    }

    var urls = saveImages_(p, cfg);
    var cols = (p.assay && p.assay.columns || []).concat(cfg.images.map(function (k) { return 'image_' + k + '_url'; }));
    var vals = (p.assay && p.assay.values || []).concat(cfg.images.map(function (k) { return urls[k] || ''; }));
    if (cfg.rawFile) { cols.push('raw_file_url'); vals.push(saveRawFile_(p, cfg)); }
    appendRow_(ss, cfg.sheet, cols, vals);

    /* A second sheet of one row per well: the plaque form sends wells, the
       minigenome form readings. The transfection form sends neither. */
    if (cfg.rows) {
      var block = p[cfg.rows] || {};
      appendRows_(ss, cfg.rowsSheet, block.columns || [], block.rows || []);
    }

    return json_({ ok: true, record_id: p.record_id || '' });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (ignored) {}
  }
}

/** Has this record_id already been written to this sheet? */
function alreadyRecorded_(ss, id, sheetName) {
  var sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2 || sh.getLastColumn() < 1) return false;
  var header = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  var col = header.indexOf('record_id');
  if (col < 0) return false;
  var ids = sh.getRange(2, col + 1, sh.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) return true;
  }
  return false;
}

function doGet() {
  return json_({ ok: true, message: 'Assay form endpoint is live. Records are posted here (form_type: plaque or transfection).' });
}

/* Sheets and Excel read a leading = + - @ as a formula, and free-text fields
   are attacker-controllable, so escape strings on write. Numbers are untouched,
   so real negative values still arrive as numbers. */
function safe_(v) {
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(v)) return "'" + v;
  return v;
}

/** Append a row, widening the header when the form gains a column. */
function appendRow_(ss, name, cols, vals) {
  appendRows_(ss, name, cols, [vals]);
}

/**
 * Append rows to a sheet, matching values to the header by column name and
 * widening the header where the form has sent a column the sheet lacks.
 * Every row goes in one write: a 96-well plate sends 96 of them, and writing
 * those one at a time left the form sitting on "Sending..." for a minute.
 */
function appendRows_(ss, name, cols, rows) {
  if (!rows.length) return;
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
  var at = cols.map(function (c) { return header.indexOf(String(c)); });
  var out = rows.map(function (vals) {
    var row = [];
    for (var i = 0; i < header.length; i++) row.push('');
    at.forEach(function (j, i) {
      if (j >= 0) row[j] = (vals[i] === undefined || vals[i] === null) ? '' : safe_(vals[i]);
    });
    return row;
  });
  sh.getRange(sh.getLastRow() + 1, 1, out.length, header.length).setValues(out);
}

/** Write this form's images to its Drive folder, return links by image key. */
function saveImages_(p, cfg) {
  var out = {};
  var images = p.images || {};
  if (!cfg.images.some(function (k) { return images[k] && images[k].dataUrl; })) return out;
  var folder = folder_(cfg.folder);
  var who = operator_(p), stem = (who ? who + '-' : '') + (p.record_id || 'record');
  cfg.images.forEach(function (k) {
    var im = images[k];
    if (!im || !im.dataUrl) return;
    var m = /^data:([^;]+);base64,(.*)$/.exec(im.dataUrl);
    if (!m || !/^image\//.test(m[1])) return; // only accept actual images
    try {
      var blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1],
        stem + '-' + k + '.jpg');
      out[k] = folder.createFile(blob).getUrl();
    } catch (err) {
      out[k] = 'upload failed: ' + String(err && err.message || err);
    }
  });
  return out;
}

/** The submitter's pseudonymous name, slugged, so image names read as theirs. */
function operator_(p) {
  var cols = (p.assay && p.assay.columns) || [], at = cols.indexOf('operator');
  var name = at < 0 ? '' : String((p.assay && p.assay.values || [])[at] || '');
  return name.toLowerCase().split(/[^a-z0-9]+/).filter(String).join('-').slice(0, 32);
}

/** Store the plate-reader export, if one came with the record. */
function saveRawFile_(p, cfg) {
  var f = (p.files || [])[0];
  if (!f || !f.dataUrl) return '';
  var m = /^data:([^;]*);base64,(.*)$/.exec(f.dataUrl);
  if (!m) return '';
  try {
    var who = operator_(p);
    var name = String(f.name || 'reader-export').replace(/[\/\\:*?"<>|]+/g, '-');
    var blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1] || 'application/octet-stream',
      (who ? who + '-' : '') + (p.record_id || 'record') + '-' + name);
    return folder_(cfg.folder).createFile(blob).getUrl();
  } catch (err) {
    return 'upload failed: ' + String(err && err.message || err);
  }
}

function folder_(name) {
  var it = DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : DriveApp.createFolder(name);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}
