/**
 * 日常表現計分板同步。
 * 部署：試算表 → 擴充功能 → Apps Script → 貼上 → 部署為網頁應用程式
 * 執行身分：我；誰可以存取：任何人。
 * 把下面的 TOKEN 改成兩支手機設定裡同一組密語。
 */
var TOKEN = 'CHANGE_ME';

function doGet(e) {
  return out_(handle_(e && e.parameter, null));
}

function doPost(e) {
  var body = {};
  try { body = JSON.parse(e.postData && e.postData.contents || '{}'); } catch (err) {}
  return out_(handle_(e && e.parameter, body));
}

function handle_(query, body) {
  query = query || {};
  var token = (body && body.token) || query.token || '';
  if (!token || token === 'CHANGE_ME' || token !== TOKEN) return { ok: false, error: '密語不對' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var book = SpreadsheetApp.getActive();
    var eventsSheet = sheet_(book, 'events', ['id', 'updatedAt', 'json']);
    var settingsSheet = sheet_(book, 'settings', ['updatedAt', 'json']);
    var stored = readEvents_(eventsSheet);
    var incoming = (body && body.events) || [];
    var merged = merge_(stored, incoming);
    writeEvents_(eventsSheet, merged);
    var current = readSettings_(settingsSheet);
    var next = current;
    if (body && body.settings) next = newer_(current, body.settings);
    if (next) writeSettings_(settingsSheet, next);
    return { ok: true, events: merged, settings: next || null };
  } finally {
    lock.releaseLock();
  }
}

function sheet_(book, name, headers) {
  var sh = book.getSheetByName(name);
  if (!sh) {
    sh = book.insertSheet(name);
    sh.appendRow(headers);
  }
  return sh;
}

function readEvents_(sh) {
  var values = sh.getDataRange().getValues();
  var map = {};
  for (var i = 1; i < values.length; i++) {
    if (!values[i][2]) continue;
    try {
      var ev = JSON.parse(values[i][2]);
      var prev = map[ev.id];
      if (!prev || String(ev.updatedAt || ev.ts || '') >= String(prev.updatedAt || prev.ts || '')) map[ev.id] = ev;
    } catch (err) {}
  }
  return Object.keys(map).map(function (k) { return map[k]; });
}

function writeEvents_(sh, events) {
  sh.clear();
  sh.appendRow(['id', 'updatedAt', 'json']);
  if (!events.length) return;
  var rows = events.map(function (ev) { return [ev.id, ev.updatedAt || ev.ts || '', JSON.stringify(ev)]; });
  sh.getRange(2, 1, rows.length, 3).setValues(rows);
}

function readSettings_(sh) {
  var values = sh.getDataRange().getValues();
  if (values.length < 2 || !values[1][1]) return null;
  try { return JSON.parse(values[1][1]); } catch (err) { return null; }
}

function writeSettings_(sh, settings) {
  if (sh.getLastRow() < 1) sh.appendRow(['updatedAt', 'json']);
  sh.getRange(2, 1, 1, 2).setValues([[settings.updatedAt || '', JSON.stringify(settings)]]);
}

function merge_(stored, incoming) {
  var map = {};
  function take(list) {
    (list || []).forEach(function (ev) {
      if (!ev || !ev.id) return;
      var prev = map[ev.id];
      if (!prev || String(ev.updatedAt || ev.ts || '') >= String(prev.updatedAt || prev.ts || '')) map[ev.id] = ev;
    });
  }
  take(stored);
  take(incoming);
  return Object.keys(map).map(function (k) { return map[k]; });
}

function newer_(a, b) {
  if (!a) return b;
  if (!b) return a;
  return String(a.updatedAt || '') >= String(b.updatedAt || '') ? a : b;
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
