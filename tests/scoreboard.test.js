const test = require('node:test');
const assert = require('node:assert');
const L = require('../scoreboard/logic.js');
const V = require('../scoreboard/version.js');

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
  assert.strictEqual(s.pin, '');
  assert.strictEqual(L.initialPin, '0000');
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

test('each day keeps a net and an end-of-day band, resetting on Monday', function () {
  var s = L.defaultSettings();
  var events = [
    { id: 'mon', type: 'score', ts: '2026-11-23T08:00:00+08:00', points: 40, deleted: false },
    { id: 'late', type: 'score', ts: '2026-11-23T23:50:00+08:00', points: 1, deleted: false },
    { id: 'tue', type: 'score', ts: '2026-11-24T00:10:00+08:00', points: -15, deleted: false },
    { id: 'gone', type: 'score', ts: '2026-11-24T22:00:00+08:00', points: -100, deleted: true },
    { id: 'settle', type: 'settle', ts: '2026-11-24T23:00:00+08:00', points: 999, stars: 2, deleted: false },
    { id: 'thu', type: 'score', ts: '2026-11-26T10:00:00+08:00', points: 180, deleted: false },
    { id: 'next', type: 'score', ts: '2026-11-30T09:00:00+08:00', points: 5, deleted: false }
  ];
  assert.strictEqual(L.dayNet(events, '2026-11-23'), 41);
  assert.strictEqual(L.dayNet(events, '2026-11-24'), -15);
  assert.strictEqual(L.dayNet(events, '2026-11-25'), 0);
  assert.strictEqual(L.endOfDayScore(events, s, '2026-11-23'), 1041);
  assert.strictEqual(L.bandFor(L.endOfDayScore(events, s, '2026-11-23'), s).id, 'blue');
  assert.strictEqual(L.endOfDayScore(events, s, '2026-11-24'), 1026);
  assert.strictEqual(L.endOfDayScore(events, s, '2026-11-25'), 1026);
  assert.strictEqual(L.endOfDayScore(events, s, '2026-11-26'), 1206);
  assert.strictEqual(L.bandFor(L.endOfDayScore(events, s, '2026-11-26'), s).id, 'gold');
  assert.strictEqual(L.endOfDayScore(events, s, '2026-11-29'), 1206);
  assert.strictEqual(L.endOfDayScore(events, s, '2026-11-30'), 1005);
  assert.strictEqual(L.bandFor(L.endOfDayScore(events, s, '2026-11-30'), s).id, 'blue');
  assert.deepStrictEqual(L.weekDates(thu), [
    '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29'
  ]);
});

test('gauge rises from grey at the bottom to gold at the top', function () {
  var s = L.defaultSettings();
  assert.ok(Math.abs(L.gaugeFraction(800, s) - 0) < 1e-9);
  assert.ok(Math.abs(L.gaugeFraction(850, s) - 0.1) < 1e-9);
  assert.ok(Math.abs(L.gaugeFraction(900, s) - 0.2) < 1e-9);
  assert.ok(Math.abs(L.gaugeFraction(1000, s) - 0.4) < 1e-9);
  assert.ok(Math.abs(L.gaugeFraction(1050, s) - 0.6) < 1e-9);
  assert.ok(Math.abs(L.gaugeFraction(1150, s) - 0.8) < 1e-9);
  assert.ok(Math.abs(L.gaugeFraction(1300, s) - 1) < 1e-9);
  assert.ok(L.gaugeFraction(1100, s) > L.gaugeFraction(1020, s));
});

test('rarest good habits include zeros and break ties by points then library order', function () {
  var items = [
    { id: 'a', category: '學習', name: '甲', points: 3 },
    { id: 'neg', category: '品格', name: '扣分項', points: -5 },
    { id: 'b', category: '作息', name: '乙', points: 10 },
    { id: 'c', category: '衛生習慣', name: '丙', points: 10 },
    { id: 'd', category: '品格', name: '丁', points: 5 },
    { id: 'e', category: '學習', name: '戊', points: 8 },
    { id: 'f', category: '作息', name: '己', points: 1 }
  ];
  var start = Date.parse('2026-11-23T00:00:00+08:00');
  var end = Date.parse('2026-11-30T00:00:00+08:00');
  var events = [
    { id: '1', type: 'score', itemId: 'a', points: 3, ts: '2026-11-24T08:00:00+08:00', deleted: false },
    { id: '2', type: 'score', itemId: 'a', points: 3, ts: '2026-11-25T08:00:00+08:00', deleted: false },
    { id: '3', type: 'score', itemId: 'e', points: 8, ts: '2026-11-26T08:00:00+08:00', deleted: false },
    { id: '4', type: 'score', itemId: 'neg', points: -5, ts: '2026-11-26T09:00:00+08:00', deleted: false },
    { id: '5', type: 'score', itemId: '', itemName: '臨時加分', points: 9, ts: '2026-11-26T10:00:00+08:00', deleted: false },
    { id: '6', type: 'settle', itemId: 'b', points: 0, stars: 2, ts: '2026-11-29T23:59:00+08:00', deleted: false },
    { id: '7', type: 'score', itemId: 'b', points: 10, ts: '2026-11-30T08:00:00+08:00', deleted: false },
    { id: '8', type: 'score', itemId: 'd', points: -1, ts: '2026-11-27T08:00:00+08:00', deleted: false }
  ];
  var top = L.rareGoodHabits(events, { items: items }, start, end, 5);
  assert.deepStrictEqual(top.map(function (r) { return r.id; }), ['b', 'c', 'd', 'f', 'e']);
  assert.strictEqual(top[0].count, 0);
  assert.strictEqual(top[0].points, 10);
  assert.strictEqual(top[1].id, 'c');
  assert.strictEqual(top[4].count, 1);
  assert.ok(top.every(function (r) { return r.id !== 'neg' && r.id !== 'a'; }));
});

test('a newer deletion tombstone removes the score and is not revived by an older copy', function () {
  var s = L.defaultSettings();
  var live = [{ id: '1', type: 'score', ts: '2026-11-26T10:00:00+08:00', updatedAt: '2026-11-26T10:00:00Z', points: 10, deleted: false }];
  var tomb = [{ id: '1', type: 'score', ts: '2026-11-26T10:00:00+08:00', updatedAt: '2026-11-26T12:00:00Z', points: 10, deleted: true, reason: '備註' }];
  var merged = L.mergeEvents(live, tomb);
  assert.strictEqual(merged.length, 1);
  assert.strictEqual(merged[0].deleted, true);
  assert.strictEqual(merged[0].reason, '備註');
  assert.strictEqual(L.weekScore(merged, s, thu), 1000);
  var revived = L.mergeEvents(merged, live);
  assert.strictEqual(revived[0].deleted, true);
  assert.strictEqual(L.weekScore(revived, s, thu), 1000);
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

test('version history lists the newest release first', function () {
  assert.strictEqual(V.current, '1.9');
  assert.strictEqual(V.history[0].version, V.current);
  assert.strictEqual(V.history[0].date, '2026-12-11');
  assert.ok(V.history[0].notes.join('').indexOf('自動更新') !== -1);
  assert.deepStrictEqual(V.history.map(function (row) { return row.version; }), ['1.9', '1.8', '1.7', '1.6', '1.5', '1.4', '1.3', '1.2', '1.1', '1.0']);
  assert.ok(V.history[1].notes.join('').indexOf('橫向') !== -1);
  V.history.forEach(function (row) {
    assert.ok(row.date === '2026-12-01' || row.date === '2026-12-02' || row.date === '2026-12-11');
    assert.ok(row.notes.length > 0);
  });
});
