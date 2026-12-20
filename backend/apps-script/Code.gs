/**
 * Bloomies Leaderboard — Google Apps Script backend
 * ===================================================
 * Free, no API keys, no server to maintain. Scores live in a Google Sheet.
 *
 * Setup (see LEADERBOARD_SETUP.md for screenshots-level detail):
 *   1. Create a Google Sheet (e.g. "Bloomies Leaderboard").
 *   2. Extensions > Apps Script, delete the placeholder, paste this file, Save.
 *   3. If the script is NOT bound to the Sheet, paste the Sheet ID into
 *      SPREADSHEET_ID below (the long id between /d/ and /edit in the Sheet URL).
 *   4. Deploy > New deployment > Web app
 *        Execute as: Me
 *        Who has access: Anyone
 *      Copy the Web app URL (ends with /exec).
 *   5. Put that URL in public/config.js -> leaderboardUrl and rebuild/redeploy
 *      (or append ?lb=<url> to the game URL for a quick test).
 *
 * API (all GET, JSON or JSONP via ?callback=...):
 *   ?action=list&mode=classic|daily&date=YYYY-MM-DD&pid=...&limit=25
 *   ?action=submit&mode=classic|daily&name=...&score=...&stage=...&combo=...&date=YYYY-MM-DD&pid=...
 *   ?action=ping
 */

/** Optional: paste the Google Sheet ID here if the script is not bound to the Sheet. */
var SPREADSHEET_ID = '';

var CONFIG = {
  SHEET_NAME: 'Leaderboard',
  MAX_NAME_LENGTH: 14,
  MAX_LIMIT: 50,
  MAX_SCORE: 9999999,
  // Daily boards older than this many days are pruned automatically on submit.
  DAILY_RETENTION_DAYS: 30,
};

var HEADERS = ['key', 'pid', 'mode', 'date', 'name', 'score', 'stage', 'combo', 'ts', 'updatedAt'];

/** Entry point for HTTP GET requests. */
function doGet(e) {
  var params = (e && e.parameter) || {};
  var payload;
  try {
    var action = String(params.action || 'list').toLowerCase();
    if (action === 'submit') {
      payload = handleSubmit_(params);
    } else if (action === 'list') {
      payload = handleList_(params);
    } else if (action === 'ping') {
      payload = { ok: true, pong: true, time: Date.now() };
    } else {
      payload = { ok: false, error: 'Unknown action' };
    }
  } catch (err) {
    payload = { ok: false, error: 'Server error: ' + (err && err.message ? err.message : String(err)) };
  }
  return respond_(payload, params.callback);
}

/** Returns JSON, or JSONP when a safe `callback` name is supplied. */
function respond_(payload, callback) {
  var json = JSON.stringify(payload)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  var cb = typeof callback === 'string' ? callback : '';
  if (/^[A-Za-z_$][A-Za-z0-9_$.]{0,64}$/.test(cb)) {
    return ContentService.createTextOutput(cb + '(' + json + ');').setMimeType(
      ContentService.MimeType.JAVASCRIPT
    );
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function openSpreadsheet_() {
  if (SPREADSHEET_ID) return SpreadsheetApp.openById(SPREADSHEET_ID);
  var ss = null;
  try {
    ss = SpreadsheetApp.getActiveSpreadsheet();
  } catch (err) {
    ss = null;
  }
  if (!ss) {
    throw new Error(
      'No spreadsheet found. Paste your Google Sheet ID into SPREADSHEET_ID at the top of Code.gs.'
    );
  }
  return ss;
}

function getSheet_() {
  var ss = openSpreadsheet_();
  var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    setupSheet_(sheet);
  }
  return sheet;
}

function setupSheet_(sheet) {
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  sheet.setFrozenRows(1);
  // Keep the date column as plain text so YYYY-MM-DD never turns into a Date object.
  sheet.getRange(2, 4, Math.max(1, sheet.getMaxRows() - 1), 1).setNumberFormat('@');
}

function toDateKey_(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(value || '').slice(0, 10);
}

function readRows_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var v = values[i];
    if (!v[0]) continue;
    rows.push({
      rowNumber: i + 2,
      key: String(v[0]),
      pid: String(v[1]),
      mode: String(v[2]),
      date: toDateKey_(v[3]),
      name: String(v[4]),
      score: Number(v[5]) || 0,
      stage: Number(v[6]) || 0,
      combo: Number(v[7]) || 1,
      ts: Number(v[8]) || 0,
      updatedAt: Number(v[9]) || 0,
    });
  }
  return rows;
}

/** Script cache, or null when CacheService is unavailable (e.g. mocked tests). */
function getCache_() {
  try {
    return CacheService.getScriptCache();
  } catch (err) {
    return null;
  }
}

var ROWS_CACHE_KEY = 'rows_v1';
var ROWS_CACHE_SECONDS = 60;

/**
 * Leaderboard reads are the expensive part (every visitor hits the Sheet).
 * Cache the parsed rows for a minute; submits invalidate the cache so a new
 * score shows up immediately.
 */
function readRowsCached_(sheet) {
  var cache = getCache_();
  if (cache) {
    try {
      var hit = cache.get(ROWS_CACHE_KEY);
      if (hit) return JSON.parse(hit);
    } catch (err) {
      // Corrupt cache entry: fall through and read the sheet.
    }
  }
  var rows = readRows_(sheet);
  if (cache) {
    try {
      var json = JSON.stringify(rows);
      // Apps Script cache values are capped at 100 KB.
      if (json.length < 90000) cache.put(ROWS_CACHE_KEY, json, ROWS_CACHE_SECONDS);
    } catch (err) {
      // Caching is best effort only.
    }
  }
  return rows;
}

function invalidateRowsCache_() {
  var cache = getCache_();
  if (!cache) return;
  try {
    cache.remove(ROWS_CACHE_KEY);
  } catch (err) {
    // Ignore cache errors.
  }
}

function parseDateKey_(raw) {
  var s = String(raw || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  var parts = s.split('-');
  var y = Number(parts[0]);
  var m = Number(parts[1]);
  var d = Number(parts[2]);
  var dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return '';
  return s;
}

function todayKey_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function sanitizeName_(raw) {
  var name = String(raw === null || raw === undefined ? '' : raw)
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[=+\-@]+/, '')
    .replace(/[<>"'`\\]/g, '')
    .trim();
  name = Array.from(name).slice(0, CONFIG.MAX_NAME_LENGTH).join('').trim();
  return name || 'Gardener';
}

function sanitizePid_(raw) {
  var pid = String(raw || '').trim();
  return /^[A-Za-z0-9_-]{8,64}$/.test(pid) ? pid : '';
}

function sanitizeMode_(raw) {
  return String(raw || '').toLowerCase() === 'daily' ? 'daily' : 'classic';
}

function sanitizeLimit_(raw) {
  var limit = Math.floor(Number(raw));
  if (!isFinite(limit) || limit <= 0) limit = 25;
  return Math.max(1, Math.min(CONFIG.MAX_LIMIT, limit));
}

/**
 * Builds one board (classic all-time, or one daily date).
 * One row per player: best score counts, ties go to whoever reached it first.
 */
function buildBoard_(rows, mode, date, pid, limit) {
  var filtered = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (r.mode === mode && (mode !== 'daily' || r.date === date)) filtered.push(r);
  }
  filtered.sort(function (a, b) {
    return b.score - a.score || a.ts - b.ts;
  });

  var total = filtered.length;
  var playerRank;
  var playerBest;
  var entries = [];
  for (var j = 0; j < filtered.length; j++) {
    var row = filtered[j];
    var isPlayer = Boolean(pid) && row.pid === pid;
    if (isPlayer && playerRank === undefined) {
      playerRank = j + 1;
      playerBest = row.score;
    }
    if (j < limit) {
      entries.push({
        rank: j + 1,
        name: row.name,
        score: row.score,
        stage: row.stage,
        combo: row.combo,
        mode: row.mode,
        date: row.date,
        ts: row.ts,
        isPlayer: isPlayer,
      });
    }
  }
  return { entries: entries, playerRank: playerRank, playerBest: playerBest, total: total };
}

function handleList_(params) {
  var mode = sanitizeMode_(params.mode);
  var date = parseDateKey_(params.date) || todayKey_();
  var pid = sanitizePid_(params.pid);
  var limit = sanitizeLimit_(params.limit);

  var sheet = getSheet_();
  var rows = readRowsCached_(sheet);
  var board = buildBoard_(rows, mode, date, pid, limit);
  return {
    ok: true,
    mode: mode,
    date: date,
    entries: board.entries,
    playerRank: board.playerRank,
    playerBest: board.playerBest,
    total: board.total,
  };
}

function handleSubmit_(params) {
  var mode = sanitizeMode_(params.mode);
  var name = sanitizeName_(params.name);
  var pid = sanitizePid_(params.pid);
  if (!pid) return { ok: false, error: 'Invalid player id' };

  var score = Math.floor(Number(params.score));
  if (!isFinite(score) || score <= 0 || score > CONFIG.MAX_SCORE) {
    return { ok: false, error: 'Invalid score' };
  }
  var stage = Math.max(0, Math.min(10, Math.floor(Number(params.stage)) || 0));
  var combo = Math.max(1, Math.min(99, Math.floor(Number(params.combo)) || 1));
  var date = parseDateKey_(params.date) || todayKey_();

  // Simple per-player throttle so a script can't hammer the sheet. Pid-rotating
  // scripts can still get around it, but casual spam is blocked.
  var throttle = getCache_();
  if (throttle) {
    try {
      var throttleKey = 'submit_' + pid;
      if (throttle.get(throttleKey)) {
        return { ok: false, error: 'Slow down: try again in a few seconds' };
      }
      throttle.put(throttleKey, '1', 8);
    } catch (err) {
      // Throttling is best effort only.
    }
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheet_();
    var rows = readRows_(sheet);
    var now = Date.now();
    var key = mode === 'daily' ? pid + '|daily|' + date : pid + '|classic';

    var existing = null;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].key === key) {
        existing = rows[i];
        break;
      }
    }

    var improved = false;
    var entry;
    if (!existing) {
      entry = {
        key: key,
        pid: pid,
        mode: mode,
        date: date,
        name: name,
        score: score,
        stage: stage,
        combo: combo,
        ts: now,
        updatedAt: now,
      };
      improved = true;
      sheet.appendRow([
        entry.key,
        entry.pid,
        entry.mode,
        entry.date,
        entry.name,
        entry.score,
        entry.stage,
        entry.combo,
        entry.ts,
        entry.updatedAt,
      ]);
    } else {
      improved = score > existing.score;
      entry = {
        key: key,
        pid: pid,
        mode: mode,
        date: date,
        // The display name is always refreshed, even when the score is not beaten,
        // so renaming yourself updates your existing board entry on the next submit.
        name: name,
        score: improved ? score : existing.score,
        stage: improved ? stage : existing.stage,
        combo: improved ? combo : existing.combo,
        ts: improved ? now : existing.ts,
        updatedAt: now,
      };
      sheet
        .getRange(existing.rowNumber, 1, 1, HEADERS.length)
        .setValues([
          [
            entry.key,
            entry.pid,
            entry.mode,
            entry.date,
            entry.name,
            entry.score,
            entry.stage,
            entry.combo,
            entry.ts,
            entry.updatedAt,
          ],
        ]);
    }

    var boardRows = [];
    for (var j = 0; j < rows.length; j++) {
      boardRows.push(rows[j].key === key ? entry : rows[j]);
    }
    if (!existing) boardRows.push(entry);

    // Fresh score should be visible immediately to list requests.
    invalidateRowsCache_();

    pruneOldDailyRows_(sheet, boardRows, date);

    var board = buildBoard_(boardRows, mode, date, pid, sanitizeLimit_(params.limit));
    return {
      ok: true,
      improved: improved,
      rank: board.playerRank,
      best: entry.score,
      total: board.total,
      mode: mode,
      date: date,
      entries: board.entries,
    };
  } finally {
    lock.releaseLock();
  }
}

/** Deletes daily rows older than the retention window (keeps the Sheet fast forever). */
function pruneOldDailyRows_(sheet, rows, todayDateKey) {
  var cutoff = retentionCutoff_(todayDateKey);
  var stale = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (typeof r.rowNumber !== 'number') continue;
    if (r.mode === 'daily' && r.date && r.date < cutoff) stale.push(r);
  }
  if (!stale.length) return;
  stale.sort(function (a, b) {
    return b.rowNumber - a.rowNumber;
  });
  for (var j = 0; j < stale.length; j++) {
    sheet.deleteRow(stale[j].rowNumber);
  }
}

function retentionCutoff_(todayDateKey) {
  var base = parseDateKey_(todayDateKey) || todayKey_();
  var parts = base.split('-');
  var dt = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  dt.setUTCDate(dt.getUTCDate() - CONFIG.DAILY_RETENTION_DAYS);
  return (
    dt.getUTCFullYear() +
    '-' +
    String(dt.getUTCMonth() + 1).padStart(2, '0') +
    '-' +
    String(dt.getUTCDate()).padStart(2, '0')
  );
}

/** Optional: run once from the Apps Script editor to create/verify the sheet + headers. */
function setup() {
  var sheet = getSheet_();
  try {
    openSpreadsheet_().toast('Bloomies leaderboard sheet is ready.', 'Bloomies', 5);
  } catch (err) {
    // Toast is only a convenience when running from the editor UI
  }
  return sheet.getName();
}
