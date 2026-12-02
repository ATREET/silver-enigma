/* 計分板純邏輯：台北週界、區間、每日扣分上限、結算、星星、合併。瀏覽器與 Node 共用。 */
(function (root) {
  'use strict';

  var TZ = 'Asia/Taipei';
  var INITIAL_PIN = '0000';
  var WEEKDAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  function defaultBands() {
    return [
      { id: 'gold', emoji: '🌟', name: '超棒週', label: '金色', min: 1150, stars: 2, reward: 'privilege', restriction: '', color: '#E8B423', bg: '#F6C945', ink: '#5C3B00' },
      { id: 'pink', emoji: '😊', name: '很好', label: '粉紅', min: 1050, stars: 1, reward: 'none', restriction: '', color: '#E8457A', bg: '#FFB3CC', ink: '#8E1240' },
      { id: 'blue', emoji: '🙂', name: '達標', label: '藍色', min: 1000, stars: 0, reward: 'none', restriction: '', color: '#2B86D1', bg: '#B7DFFB', ink: '#0A3E66' },
      { id: 'purple', emoji: '😔', name: '要加油', label: '紫色', min: 900, stars: 0, reward: 'restrict', restriction: '下週平板時間減半', color: '#A44BC4', bg: '#E7C0F2', ink: '#5C1878' },
      { id: 'grey', emoji: '⚠️', name: '需要調整', label: '灰色', min: null, stars: 0, reward: 'restrict', restriction: '暫停平板，改閱讀或戶外', color: '#5C6778', bg: '#C5CED8', ink: '#1E2730' }
    ];
  }

  function defaultPrivileges() {
    return [
      '週末多30分鐘平板或電視',
      '選一次晚餐或週末點心',
      '睡前多15分鐘故事或聊天',
      '選一部週末家庭電影',
      '週末晚睡30分鐘',
      '選一個週末出遊地點'
    ];
  }

  function item(id, category, name, points) {
    return { id: id, category: category, name: name, points: points };
  }

  function defaultItems() {
    return [
      item('l1', '學習', '拖延不做作業', -5),
      item('l2', '學習', '作業隨便做', -3),
      item('l3', '學習', '鋼琴超過兩天沒練或隨便練', -10),
      item('l4', '學習', '參加活動卻沒練習', -5),
      item('l5', '學習', '寫作業有運用計時器', 3),
      item('l6', '學習', '寫作業仔細用心', 3),
      item('l7', '學習', '主動閱讀15分鐘以上', 5),
      item('l8', '學習', '專心閱讀30分鐘以上', 10),
      item('l9', '學習', '主動且專心練琴', 3),
      item('l10', '學習', '特別練習不熟的琴譜', 10),
      item('r1', '作息', '超過睡覺時間5分鐘', -5),
      item('r2', '作息', '超過10點睡覺', -15),
      item('r3', '作息', '睡前沒整理隔天的東西', -5),
      item('r4', '作息', '賴床（叫三次以上）', -5),
      item('r5', '作息', '出門拖拖拉拉', -5),
      item('r6', '作息', '看電視或平板手機超時', -5),
      item('r7', '作息', '自己起床或叫一次以內就起床', 5),
      item('r8', '作息', '35分前出門上學', 3),
      item('r9', '作息', '提前或準時上床睡覺', 10),
      item('r10', '作息', '提前準備好並在門口等待大家出門', 5),
      item('h1', '衛生習慣', '回家、飯前、上完廁所沒洗手（或隨便洗手）', -5),
      item('h2', '衛生習慣', '洗澡超過30分鐘', -5),
      item('h3', '衛生習慣', '東西亂丟不收', -5),
      item('h4', '衛生習慣', '書桌或地上有垃圾', -5),
      item('h5', '衛生習慣', '房間髒亂沒整理', -10),
      item('h6', '衛生習慣', '早晚都刷牙', 5),
      item('h7', '衛生習慣', '主動洗手', 3),
      item('h8', '衛生習慣', '主動進浴室洗澡不拖拉', 5),
      item('h9', '衛生習慣', '書桌保持乾淨整齊', 10),
      item('h10', '衛生習慣', '房間維持乾淨整齊', 15),
      item('c1', '品格', '打人、推人、傷害人', -10),
      item('c2', '品格', '說謊', -10),
      item('c3', '品格', '罵人或說傷人的話', -5),
      item('c4', '品格', '故意破壞東西', -5),
      item('c5', '品格', '故意說不禮貌的話', -5),
      item('c6', '品格', '生氣時主動冷靜，沒有動手或說不好聽的話', 10),
      item('c7', '品格', '會等待輪流，沒有插嘴或插隊', 5),
      item('c8', '品格', '更換活動或地點時有配合，沒吵鬧或要求延長時間', 5),
      item('c9', '品格', '誠實承認錯誤', 10),
      item('c10', '品格', '輕聲細語有禮貌、說謝謝或對不起', 5),
      item('c11', '品格', '願意幫忙或分享', 5),
      item('c12', '品格', '尊重別人的選擇或意見', 5),
      item('c13', '品格', '爭吵後主動和好或道歉', 5)
    ];
  }

  function defaultSettings() {
    return {
      title: '靖惟的本週表現',
      childName: '靖惟',
      startScore: 1000,
      dailyCap: 50,
      starCost: 8,
      giftLabel: '小禮物（書、玩具、約會）',
      pin: '',
      syncUrl: '',
      syncToken: '',
      updatedAt: '',
      bands: defaultBands(),
      privileges: defaultPrivileges(),
      items: defaultItems()
    };
  }

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function taipeiParts(ms) {
    var fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
      weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    });
    var bag = {};
    fmt.formatToParts(new Date(ms)).forEach(function (p) { if (p.type !== 'literal') bag[p.type] = p.value; });
    return {
      year: +bag.year, month: +bag.month, day: +bag.day,
      weekday: WEEKDAYS[bag.weekday],
      hour: +bag.hour, minute: +bag.minute,
      ymd: bag.year + '-' + bag.month + '-' + bag.day
    };
  }

  function taipeiYMD(ms) { return taipeiParts(ms).ymd; }

  function parseTaipei(ymd, hm) {
    return Date.parse(ymd + 'T' + (hm || '00:00') + ':00+08:00');
  }

  function addDaysYMD(ymd, days) {
    var ms = parseTaipei(ymd, '12:00') + days * 86400000;
    return taipeiYMD(ms);
  }

  function weekStartMs(ms) {
    var p = taipeiParts(ms);
    var fromMon = p.weekday === 0 ? 6 : p.weekday - 1;
    var monday = addDaysYMD(p.ymd, -fromMon);
    return parseTaipei(monday, '00:00');
  }

  function weekEndMs(ms) { return weekStartMs(ms) + 7 * 86400000; }

  function weekId(ms) { return taipeiYMD(weekStartMs(ms)); }

  function dayKey(ms) { return taipeiYMD(ms); }

  function sortedBands(settings) {
    return (settings.bands || []).slice().sort(function (a, b) {
      var am = a.min == null ? -Infinity : +a.min;
      var bm = b.min == null ? -Infinity : +b.min;
      return bm - am;
    });
  }

  function bandFor(score, settings) {
    var bands = sortedBands(settings);
    for (var i = 0; i < bands.length; i++) {
      var min = bands[i].min == null ? -Infinity : +bands[i].min;
      if (score >= min) return bands[i];
    }
    return bands[bands.length - 1] || null;
  }

  function nextBand(score, settings) {
    var bands = sortedBands(settings);
    var higher = null;
    for (var i = bands.length - 1; i >= 0; i--) {
      var min = bands[i].min == null ? -Infinity : +bands[i].min;
      if (min > score) higher = bands[i];
    }
    return higher;
  }

  function activeEvents(events) {
    return (events || []).filter(function (e) { return e && !e.deleted && e.type !== 'delete'; });
  }

  function scoreEventsInRange(events, start, end) {
    return activeEvents(events).filter(function (e) {
      if (e.type && e.type !== 'score') return false;
      var t = Date.parse(e.ts);
      return t >= start && t < end;
    }).sort(function (a, b) { return Date.parse(a.ts) - Date.parse(b.ts); });
  }

  function weekScore(events, settings, ms) {
    var start = weekStartMs(ms);
    var list = scoreEventsInRange(events, start, weekEndMs(ms));
    var sum = 0;
    list.forEach(function (e) { sum += +e.points || 0; });
    return (+settings.startScore || 0) + sum;
  }

  function dayNet(events, ymd) {
    var sum = 0;
    activeEvents(events).forEach(function (e) {
      if (e.type && e.type !== 'score') return;
      if (dayKey(Date.parse(e.ts)) !== ymd) return;
      sum += +e.points || 0;
    });
    return sum;
  }

  function endOfDayScore(events, settings, ymd) {
    var noon = Date.parse(ymd + 'T12:00:00+08:00');
    var start = weekStartMs(noon);
    var end = parseTaipei(addDaysYMD(ymd, 1), '00:00');
    var list = scoreEventsInRange(events, start, end);
    var sum = 0;
    list.forEach(function (e) { sum += +e.points || 0; });
    return (+settings.startScore || 0) + sum;
  }

  function weekDates(ms) {
    var start = weekStartMs(ms);
    var days = [];
    for (var i = 0; i < 7; i++) days.push(taipeiYMD(start + i * 86400000 + 12 * 3600000));
    return days;
  }

  function dayNegativeSum(events, ymd) {
    var sum = 0;
    activeEvents(events).forEach(function (e) {
      if (e.type && e.type !== 'score') return;
      if (dayKey(Date.parse(e.ts)) !== ymd) return;
      if ((+e.points || 0) < 0) sum += +e.points;
    });
    return sum;
  }

  function clampDeduction(alreadyNegative, points, capMagnitude) {
    var pts = +points || 0;
    if (pts >= 0) return { points: pts, warning: '' };
    var cap = -Math.abs(+capMagnitude || 0);
    var room = cap - alreadyNegative;
    if (room >= 0) return { points: 0, warning: '今天扣分已到上限 ' + cap + '，這筆不加。' };
    if (pts < room) return { points: room, warning: '超過每日扣分上限，這筆改為 ' + room + '。' };
    return { points: pts, warning: '' };
  }

  function prepareScore(events, settings, points, ts) {
    var ymd = dayKey(Date.parse(ts));
    return clampDeduction(dayNegativeSum(events, ymd), points, settings.dailyCap);
  }

  function starBalance(events, cost) {
    var stars = 0;
    var price = cost || 8;
    activeEvents(events).forEach(function (e) {
      if (e.type === 'settle') stars += +e.stars || 0;
      if (e.type === 'redeem') stars -= +e.stars || price;
    });
    return stars;
  }

  function settledWeekIds(events) {
    var ids = {};
    activeEvents(events).forEach(function (e) { if (e.type === 'settle' && e.weekId) ids[e.weekId] = e; });
    return ids;
  }

  function ensureSettlements(events, settings, now) {
    var nowMs = +now;
    var currentStart = weekStartMs(nowMs);
    var earliest = currentStart;
    activeEvents(events).forEach(function (e) {
      if (e.type === 'settle' || e.type === 'redeem') return;
      var t = Date.parse(e.ts);
      if (t < earliest) earliest = weekStartMs(t);
    });
    var have = settledWeekIds(events);
    var created = [];
    for (var cursor = earliest; cursor < currentStart; cursor += 7 * 86400000) {
      var id = weekId(cursor);
      if (have[id]) continue;
      var score = weekScore(events.concat(created), settings, cursor + 3600000);
      var band = bandFor(score, settings);
      created.push({
        id: 'settle-' + id,
        type: 'settle',
        weekId: id,
        ts: new Date(cursor + 7 * 86400000 - 1000).toISOString(),
        updatedAt: new Date(nowMs).toISOString(),
        score: score,
        bandId: band ? band.id : '',
        stars: band ? (+band.stars || 0) : 0,
        privilege: '',
        restriction: band && band.reward === 'restrict' ? (band.restriction || '') : '',
        deleted: false
      });
    }
    return created;
  }

  function mergeEvents(local, remote) {
    var map = {};
    function take(list) {
      (list || []).forEach(function (e) {
        if (!e || !e.id) return;
        var prev = map[e.id];
        var stamp = e.updatedAt || e.ts || '';
        var prevStamp = prev ? (prev.updatedAt || prev.ts || '') : '';
        if (!prev || stamp >= prevStamp) map[e.id] = e;
      });
    }
    take(local);
    take(remote);
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) {
      return String(a.ts || '').localeCompare(String(b.ts || ''));
    });
  }

  function mergeSettings(a, b) {
    if (!a) return b || null;
    if (!b) return a;
    return String(a.updatedAt || '') >= String(b.updatedAt || '') ? a : b;
  }

  function gaugeFraction(score, settings) {
    var bands = sortedBands(settings).slice().reverse();
    var n = bands.length || 1;
    var idx = 0;
    for (var i = 0; i < bands.length; i++) {
      var min = bands[i].min == null ? -Infinity : +bands[i].min;
      if (score >= min) idx = i;
    }
    var band = bands[idx] || { min: null };
    var next = bands[idx + 1];
    var floor;
    var ceil;
    if (band.min == null) {
      ceil = next ? +next.min : score;
      floor = ceil - 100;
    } else if (!next) {
      floor = +band.min;
      ceil = floor + 150;
    } else {
      floor = +band.min;
      ceil = +next.min;
    }
    var span = ceil - floor || 1;
    var within = (score - floor) / span;
    if (within < 0) within = 0;
    if (within > 1) within = 1;
    return (idx + within) / n;
  }

  function rareGoodHabits(events, settings, startMs, endMs, limit) {
    var items = (settings.items || []).filter(function (it) { return it && (+it.points || 0) > 0; });
    var known = {};
    items.forEach(function (it) { known[it.id] = true; });
    var counts = {};
    scoreEventsInRange(events, startMs, endMs).forEach(function (e) {
      if (!e.itemId || !known[e.itemId]) return;
      if ((+e.points || 0) <= 0) return;
      counts[e.itemId] = (counts[e.itemId] || 0) + 1;
    });
    var ranked = items.map(function (it, index) {
      return {
        id: it.id, name: it.name, category: it.category || '',
        points: +it.points || 0, count: counts[it.id] || 0, order: index
      };
    });
    ranked.sort(function (a, b) {
      if (a.count !== b.count) return a.count - b.count;
      if (b.points !== a.points) return b.points - a.points;
      return a.order - b.order;
    });
    return ranked.slice(0, limit == null ? 5 : limit);
  }

  function categoryTotals(events, settings, ms) {
    var start = weekStartMs(ms);
    var totals = {};
    scoreEventsInRange(events, start, weekEndMs(ms)).forEach(function (e) {
      var key = e.category || '其他';
      totals[key] = (totals[key] || 0) + (+e.points || 0);
    });
    return totals;
  }

  var api = {
    TZ: TZ,
    defaultBands: defaultBands,
    defaultPrivileges: defaultPrivileges,
    defaultItems: defaultItems,
    defaultSettings: defaultSettings,
    taipeiParts: taipeiParts,
    taipeiYMD: taipeiYMD,
    weekStartMs: weekStartMs,
    weekEndMs: weekEndMs,
    weekId: weekId,
    dayKey: dayKey,
    bandFor: bandFor,
    nextBand: nextBand,
    sortedBands: sortedBands,
    weekScore: weekScore,
    dayNet: dayNet,
    endOfDayScore: endOfDayScore,
    weekDates: weekDates,
    dayNegativeSum: dayNegativeSum,
    clampDeduction: clampDeduction,
    prepareScore: prepareScore,
    scoreEventsInRange: scoreEventsInRange,
    starBalance: starBalance,
    ensureSettlements: ensureSettlements,
    mergeEvents: mergeEvents,
    mergeSettings: mergeSettings,
    categoryTotals: categoryTotals,
    gaugeFraction: gaugeFraction,
    rareGoodHabits: rareGoodHabits,
    initialPin: INITIAL_PIN
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ScoreLogic = api;
})(typeof self !== 'undefined' ? self : this);
