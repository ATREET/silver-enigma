const test = require('node:test');
const assert = require('node:assert');
const L = require('../scoreboard/logic.js');

const thu = Date.parse('2026-11-26T15:00:00+08:00');
const sunLate = Date.parse('2026-11-29T23:30:00+08:00');
const nextMon = Date.parse('2026-11-30T00:00:00+08:00');

test('Taipei week starts Monday 00:00 and ends at the next Monday', function () {
  assert.strictEqual(L.weekId(thu), '2026-11-23');
  assert.strictEqual(L.weekId(sunLate), '2026-11-23');
  assert.strictEqual(L.weekId(nextMon), '2026-11-30');
  assert.strictEqual(L.weekStartMs(sunLate), Date.parse('2026-11-23T00:00:00+08:00'));
  assert.strictEqual(L.weekEndMs(thu), Date.parse('2026-11-30T00:00:00+08:00'));
});

test('bands and brighter gold threshold', function () {
  var s = L.defaultSettings();
  assert.strictEqual(L.bandFor(1150, s).id, 'gold');
  assert.strictEqual(L.bandFor(1149, s).id, 'pink');
  assert.strictEqual(L.bandFor(1000, s).id, 'blue');
  assert.strictEqual(L.bandFor(900, s).id, 'purple');
  assert.strictEqual(L.bandFor(899, s).id, 'grey');
  assert.strictEqual(L.nextBand(1086, s).id, 'gold');
  assert.ok(s.bands[0].color.toLowerCase() > '#d0');
  assert.strictEqual(s.title, '靖惟的本週表現');
  assert.strictEqual(s.childName, '靖惟');
  assert.strictEqual(s.starCost, 8);
  assert.strictEqual(s.dailyCap, 50);
  assert.strictEqual(s.items.length, 43);
});

test('week score ignores other weeks and deleted rows', function () {
  var s = L.defaultSettings();
  var events = [
    { id: 'a', type: 'score', ts: '2026-11-26T10:00:00+08:00', points: 10, deleted: false },
    { id: 'b', type: 'score', ts: '2026-11-26T11:00:00+08:00', points: -5, deleted: true },
    { id: 'c', type: 'score', ts: '2026-11-30T01:00:00+08:00', points: 100, deleted: false }
  ];
  assert.strictEqual(L.weekScore(events, s, thu), 1010);
  assert.strictEqual(L.weekScore(events, s, nextMon), 1100);
});

test('daily deduction cap clamps and warns', function () {
  var events = [
    { id: 'a', type: 'score', ts: '2026-11-26T08:00:00+08:00', points: -45, deleted: false }
  ];
  var hit = L.prepareScore(events, L.defaultSettings(), -10, '2026-11-26T09:00:00+08:00');
  assert.strictEqual(hit.points, -5);
  assert.ok(hit.warning);
  events.push({ id: 'b', type: 'score', ts: '2026-11-26T09:00:00+08:00', points: -5, deleted: false });
  var full = L.prepareScore(events, L.defaultSettings(), -3, '2026-11-26T10:00:00+08:00');
  assert.strictEqual(full.points, 0);
  var plus = L.prepareScore(events, L.defaultSettings(), 8, '2026-11-26T10:00:00+08:00');
  assert.strictEqual(plus.points, 8);
  assert.strictEqual(plus.warning, '');
});

test('settlement awards stars once and redeem spends 8', function () {
  var s = L.defaultSettings();
  var events = [
    { id: 'a', type: 'score', ts: '2026-11-26T10:00:00+08:00', points: 200, deleted: false }
  ];
  var created = L.ensureSettlements(events, s, nextMon);
  assert.strictEqual(created.length, 1);
  assert.strictEqual(created[0].weekId, '2026-11-23');
  assert.strictEqual(created[0].score, 1200);
  assert.strictEqual(created[0].bandId, 'gold');
  assert.strictEqual(created[0].stars, 2);
  var again = L.ensureSettlements(events.concat(created), s, nextMon);
  assert.strictEqual(again.length, 0);
  var withRedeem = created.concat([{ id: 'r', type: 'redeem', ts: '2026-11-30T08:00:00+08:00', stars: 8, deleted: false }]);
  assert.strictEqual(L.starBalance(created, 8), 2);
  assert.strictEqual(L.starBalance(withRedeem, 8), -6);
});

test('merge keeps newest event by uuid and newest settings', function () {
  var local = [{ id: '1', ts: '2026-11-26T01:00:00Z', updatedAt: '2026-11-26T01:00:00Z', points: 3, deleted: false }];
  var remote = [{ id: '1', ts: '2026-11-26T01:00:00Z', updatedAt: '2026-11-26T02:00:00Z', points: 3, deleted: true }, { id: '2', ts: '2026-11-26T03:00:00Z', points: 5, deleted: false }];
  var merged = L.mergeEvents(local, remote);
  assert.strictEqual(merged.length, 2);
  assert.strictEqual(merged[0].deleted, true);
  var settings = L.mergeSettings({ title: '甲', updatedAt: '2026-11-01' }, { title: '靖惟的本週表現', updatedAt: '2026-11-02' });
  assert.strictEqual(settings.title, '靖惟的本週表現');
});
