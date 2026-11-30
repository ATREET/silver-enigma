(function () {
  'use strict';
  var L = window.ScoreLogic;
  var KEY = 'scoreboard.v1';
  var REC_KEY = 'scoreboard.recorder';
  var DEV_KEY = 'scoreboard.device';
  var state = loadState();
  var settings = state.settings;
  var screen = 'home';
  var addSign = 1;
  var addCat = '學習';
  var pickedId = '';
  var custom = { name: '', points: 5, reason: '', save: false };
  var overview = 'week';
  var editingTitle = false;
  var syncState = settings.syncUrl ? 'idle' : 'unset';
  var modal = null;

  function loadState() {
    var fresh = { settings: L.defaultSettings(), events: [] };
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (raw && raw.settings) fresh = raw;
    } catch (e) {}
    var base = L.defaultSettings();
    Object.keys(base).forEach(function (k) {
      if (fresh.settings[k] == null || fresh.settings[k] === '') {
        if (k === 'pin' || k === 'syncUrl' || k === 'syncToken' || k === 'updatedAt') return;
        if (fresh.settings[k] == null) fresh.settings[k] = base[k];
      }
    });
    if (!fresh.settings.title) fresh.settings.title = base.title;
    if (!fresh.settings.childName) fresh.settings.childName = base.childName;
    if (!fresh.events) fresh.events = [];
    return fresh;
  }
  function deviceId() {
    var id = localStorage.getItem(DEV_KEY);
    if (!id) { id = uuid(); localStorage.setItem(DEV_KEY, id); }
    return id;
  }
  function recorder() { return localStorage.getItem(REC_KEY) || '媽媽'; }
  function uuid() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 3 | 8)).toString(16);
    });
  }
  function saveLocal() {
    settings.updatedAt = settings.updatedAt || new Date().toISOString();
    state.settings = settings;
    localStorage.setItem(KEY, JSON.stringify(state));
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg) {
    var el = document.getElementById('toast');
    el.hidden = false;
    el.textContent = msg;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.hidden = true; }, 2800);
  }
  function nowIso() { return new Date().toISOString(); }
  function whoClass(name) { return name === '爸爸' ? 'ba' : 'ma'; }
  function whoShort(name) { return name === '爸爸' ? '爸' : '媽'; }
  function fmtTime(ts) {
    var p = L.taipeiParts(Date.parse(ts));
    return (p.hour < 10 ? '0' : '') + p.hour + ':' + (p.minute < 10 ? '0' : '') + p.minute;
  }
  function fmtDay(ymd) {
    var ms = Date.parse(ymd + 'T12:00:00+08:00');
    var p = L.taipeiParts(ms);
    return p.month + '月' + p.day + '日 週' + '日一二三四五六'[p.weekday];
  }
  function bandOf(score) { return L.bandFor(score, settings); }
  function touchSettings() { settings.updatedAt = nowIso(); }

  function boot() {
    var extra = L.ensureSettlements(state.events, settings, Date.now());
    if (extra.length) { state.events = state.events.concat(extra); saveLocal(); }
    render();
    syncNow();
  }

  function render() {
    document.getElementById('rail').innerHTML = navHtml(true);
    document.getElementById('tabs').innerHTML = navHtml(false);
    var main = document.getElementById('main');
    var band = bandOf(L.weekScore(state.events, settings, Date.now()));
    document.body.style.background = screen === 'home' && band ? band.bg : '';
    if (screen === 'home') main.innerHTML = viewHome();
    else if (screen === 'add') main.innerHTML = viewAdd();
    else if (screen === 'log') main.innerHTML = viewLog();
    else if (screen === 'overview') main.innerHTML = viewOverview();
    else main.innerHTML = viewSettings();
    var modalEl = document.getElementById('modal');
    modalEl.hidden = !modal;
    modalEl.innerHTML = modal ? modal.html : '';
  }
  function navHtml(rail) {
    var items = [['home', '🏠', '主畫面'], ['log', '📋', '紀錄'], ['overview', '📊', '總覽'], ['settings', '⚙️', '設定']];
    return items.map(function (it) {
      return '<button class="' + (rail ? '' : 'tab ') + (screen === it[0] ? 'on' : '') + '" data-nav="' + it[0] + '"><span class="ti">' + it[1] + '</span>' + it[2] + '</button>';
    }).join('');
  }
  function syncLabel() {
    if (syncState === 'ok') return '已同步';
    if (syncState === 'syncing') return '同步中';
    if (syncState === 'offline') return '離線';
    if (syncState === 'error') return '待同步';
    return '尚未設定';
  }

  function viewHome() {
    var now = Date.now();
    var score = L.weekScore(state.events, settings, now);
    var band = bandOf(score);
    var next = L.nextBand(score, settings);
    var stars = L.starBalance(state.events, settings.starCost);
    var today = todayStats(now);
    var recent = L.scoreEventsInRange(state.events, L.weekStartMs(now), L.weekEndMs(now)).slice(-3).reverse();
    var prev = previousSettlement(now);
    var chip = privilegeChip(prev);
    var pct = 0;
    var hint = '已在最高區間';
    if (next && next.min != null) {
      var floor = band && band.min != null ? band.min : score;
      pct = Math.max(0, Math.min(100, (score - floor) / (next.min - floor) * 100));
      hint = '再 ' + (next.min - score) + ' 分就到 ' + next.emoji + ' ' + next.name;
    }
    var ladder = L.sortedBands(settings).map(function (b) {
      var on = band && b.id === band.id;
      var range = b.min == null ? '其餘' : (b.min + '+');
      return '<div class="ladder-item' + (on ? ' on' : '') + '" style="background:' + b.bg + ';color:' + b.ink + ';' + (on ? 'border-color:' + b.color : '') + '"><span>' + b.emoji + '</span><span class="nm">' + esc(b.name) + '</span><span class="rg">' + esc(b.label) + ' ' + range + '</span></div>';
    }).join('');
    var starIcons = '';
    for (var i = 0; i < settings.starCost; i++) starIcons += i < (stars % settings.starCost) ? '⭐' : '<span style="opacity:.28">⭐</span>';
    var need = settings.starCost - (stars % settings.starCost);
    if (stars > 0 && stars % settings.starCost === 0) need = 0;
    var quick = settings.items.filter(function (it) { return it.points > 0; }).slice(0, 6).map(function (it) {
      return '<button class="item-card" data-quick="' + esc(it.id) + '"><b>' + esc(it.name) + '</b><span class="pts up">+' + it.points + '</span></button>';
    }).join('');
    return '<div class="home"><div class="home-primary"><div class="home-top"><div><div class="kicker">' + esc(fmtDay(L.dayKey(now))) + '</div>' +
      '<button class="title-btn" id="titleBtn" data-edit-title="1">' + esc(settings.title) + '</button></div>' +
      '<button class="sync-pill' + (syncState === 'ok' || syncState === 'unset' ? '' : ' warn') + '" data-sync="1"><i class="sync-dot"></i>' + syncLabel() + '</button></div>' +
      '<div class="hero" style="background:' + band.bg + ';color:' + band.ink + '"><div class="score">' + score + '</div>' +
      '<div class="band-hero"><div class="band-emoji">' + band.emoji + '</div><div><div class="band-title">' + esc(band.name) + '</div><div class="band-sub">' + esc(band.label) + ' · ' + bandRange(band) + '</div></div></div>' +
      (chip ? '<div class="priv-chip">' + chip + '</div>' : '') + '</div>' +
      '<div class="ladder">' + ladder + '</div>' +
      '<div class="prog"><div class="prog-labels"><span>' + (band.min == null ? '' : band.min + ' ' + esc(band.label)) + '</span><span class="goal">' + (next ? next.min + ' ' + esc(next.label) : '') + '</span></div>' +
      '<div class="track"><div class="fill" style="width:' + pct + '%;background:' + band.color + '"></div></div><div class="prog-hint" style="color:' + band.ink + '">' + hint + '</div></div>' +
      '<div class="card star-card"><div class="stars">' + starIcons + '</div><div class="star-meta"><b>星星 ' + stars + ' / ' + settings.starCost + '</b><span>' + (need === 0 ? '可以換禮物了' : '再集 ' + need + ' 顆可換' + esc(settings.giftLabel)) + '</span></div>' +
      (stars >= settings.starCost ? '<button class="redeem" data-redeem="1">兌換</button>' : '') + '</div></div>' +
      '<div class="home-secondary"><div class="card today-card"><div><div class="tl">今天淨變化</div><div class="ts">已記錄 ' + today.count + ' 筆</div></div><div><div class="net ' + (today.net >= 0 ? 'up' : 'dn') + '">' + signed(today.net) + '</div><div class="cap-mini">已扣 ' + today.deducted + ' / −' + settings.dailyCap + '</div></div></div>' +
      '<div class="cta-row"><button class="cta plus" data-go-add="1">＋ 加分</button><button class="cta minus" data-go-add="-1">－ 扣分</button></div>' +
      '<div class="quick-grid">' + quick + '</div>' +
      '<div class="recent-head">最近紀錄 <button data-nav="log">全部</button></div><div class="card">' + (recent.length ? recent.map(entryHtml).join('') : '<div class="entry"><div class="ename">尚無紀錄</div></div>') + '</div></div></div>';
  }

  function bandRange(b) {
    var bands = L.sortedBands(settings);
    var idx = bands.findIndex(function (x) { return x.id === b.id; });
    if (b.min == null) return '其餘';
    var above = idx > 0 ? bands[idx - 1].min - 1 : null;
    return above == null ? (b.min + ' 以上') : (b.min + '–' + above);
  }
  function privilegeChip(prev) {
    if (!prev) return '新的一週開始了';
    if (prev.privilege) return '🎁 本週特權：' + esc(prev.privilege);
    if (prev.restriction) return '本週約定：' + esc(prev.restriction);
    if (prev.bandId === 'gold') return '🌟 上週超棒，還沒選特權';
    return '';
  }
  function previousSettlement(now) {
    var current = L.weekId(now);
    var list = state.events.filter(function (e) { return e.type === 'settle' && !e.deleted && e.weekId < current; });
    list.sort(function (a, b) { return a.weekId < b.weekId ? -1 : 1; });
    return list[list.length - 1] || null;
  }
  function todayStats(now) {
    var ymd = L.dayKey(now);
    var list = L.activeEvents ? null : null;
    var rows = state.events.filter(function (e) { return !e.deleted && (!e.type || e.type === 'score') && L.dayKey(Date.parse(e.ts)) === ymd; });
    var net = 0, deducted = 0;
    rows.forEach(function (e) { net += +e.points || 0; if (e.points < 0) deducted += e.points; });
    return { net: net, deducted: deducted, count: rows.length };
  }
  function entryHtml(e) {
    var up = (+e.points || 0) >= 0;
    return '<button class="entry" data-event="' + esc(e.id) + '"><div class="etime">' + fmtTime(e.ts) + '</div><div class="ename">' + esc(e.itemName || e.item || '') + (e.reason ? '<div class="run">' + esc(e.reason) + '</div>' : '') + '</div><div class="epts ' + (up ? 'up' : 'dn') + '">' + signed(e.points) + '</div><div class="who ' + whoClass(e.recorder) + '">' + whoShort(e.recorder) + '</div></button>';
  }
  function signed(n) { n = +n || 0; return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n); }

  function viewAdd() {
    var cats = ['學習', '作息', '衛生習慣', '品格'];
    var items = settings.items.filter(function (it) { return it.category === addCat && ((addSign > 0) === (it.points > 0)); });
    return '<div class="nav"><button data-nav="home">‹</button><h2>' + (addSign > 0 ? '加分' : '扣分') + '</h2><span></span></div>' +
      '<div class="seg"><button data-sign="1" class="' + (addSign > 0 ? 'on' : '') + '">加分 ＋</button><button data-sign="-1" class="' + (addSign < 0 ? 'on' : '') + '">扣分 －</button></div>' +
      '<div class="recorders"><button data-rec="爸爸" class="' + (recorder() === '爸爸' ? 'on ba' : '') + '">爸爸</button><button data-rec="媽媽" class="' + (recorder() === '媽媽' ? 'on ma' : '') + '">媽媽</button></div>' +
      '<div class="cats">' + cats.map(function (c) { return '<button data-cat="' + esc(c) + '" class="' + (c === addCat ? 'on' : '') + '">' + esc(c) + '</button>'; }).join('') + '</div>' +
      '<div class="item-grid">' + items.map(function (it) {
        return '<button class="item-card' + (pickedId === it.id ? ' on' : '') + '" data-pick="' + esc(it.id) + '"><b>' + esc(it.name) + '</b><span class="pts ' + (it.points > 0 ? 'up' : 'dn') + '">' + signed(it.points) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="card custom"><h3 style="margin:0">自訂' + (addSign > 0 ? '加分' : '扣分') + '</h3>' +
      '<input id="cName" placeholder="項目" value="' + esc(custom.name) + '">' +
      '<input id="cPts" inputmode="numeric" placeholder="分數" value="' + esc(custom.points) + '">' +
      '<input id="cReason" placeholder="原因（可空白）" value="' + esc(custom.reason) + '">' +
      '<label class="check"><input type="checkbox" id="cSave"' + (custom.save ? ' checked' : '') + '> 加入項目庫</label></div>' +
      '<button class="confirm" data-confirm-add="1">確認' + (addSign > 0 ? '加分' : '扣分') + '</button>';
  }

  function viewLog() {
    var groups = {};
    state.events.filter(function (e) { return !e.deleted && (!e.type || e.type === 'score'); }).forEach(function (e) {
      var d = L.dayKey(Date.parse(e.ts));
      (groups[d] = groups[d] || []).push(e);
    });
    var days = Object.keys(groups).sort().reverse();
    if (!days.length) return '<div class="nav"><h2>紀錄</h2></div><p class="muted">還沒有紀錄。</p>';
    return '<div class="nav"><h2>紀錄</h2></div>' + days.map(function (d) {
      var rows = groups[d].slice().sort(function (a, b) { return Date.parse(a.ts) - Date.parse(b.ts); });
      return '<div class="day-group"><h3>' + esc(fmtDay(d)) + '</h3><div class="card">' + rows.map(function (e) {
        return entryHtml(e);
      }).join('') + '</div></div>';
    }).join('') + '<p class="muted">點一筆可修改或刪除（需要家長 PIN）。</p>';
  }

  function viewOverview() {
    var now = Date.now();
    var start = L.weekStartMs(now);
    var days = [];
    for (var i = 0; i < 7; i++) days.push(L.taipeiYMD(start + i * 86400000 + 12 * 3600000));
    var pts = days.map(function (d) { return endOfDayScore(d); });
    var gained = 0, lost = 0;
    L.scoreEventsInRange(state.events, start, L.weekEndMs(now)).forEach(function (e) {
      if (e.points > 0) gained += e.points; else lost += e.points;
    });
    var totals = L.categoryTotals(state.events, settings, now);
    var maxAbs = 1;
    Object.keys(totals).forEach(function (k) { maxAbs = Math.max(maxAbs, Math.abs(totals[k])); });
    var cats = Object.keys(totals).map(function (k) {
      var w = Math.round(Math.abs(totals[k]) / maxAbs * 100);
      return '<div class="bar-row"><span>' + esc(k) + '</span><div class="bar-track"><i style="width:' + w + '%;background:' + (totals[k] >= 0 ? '#7A9E8A' : '#C4897B') + '"></i></div><b>' + signed(totals[k]) + '</b></div>';
    }).join('');
    var freq = topItems(start, L.weekEndMs(now));
    var settlements = state.events.filter(function (e) { return e.type === 'settle' && !e.deleted; }).sort(function (a, b) { return a.weekId < b.weekId ? 1 : -1; });
    var month = monthCalendar(now);
    return '<div class="nav"><h2>總覽</h2><div class="seg"><button data-ov="week" class="' + (overview === 'week' ? 'on' : '') + '">本週</button><button data-ov="month" class="' + (overview === 'month' ? 'on' : '') + '">本月</button></div></div>' +
      (overview === 'week'
        ? weekChart(days, pts) + '<div class="stats"><div class="stat"><div class="lb">本週加分</div><div class="vl up">+' + gained + '</div></div><div class="stat"><div class="lb">本週扣分</div><div class="vl dn">' + lost + '</div></div><div class="stat"><div class="lb">淨變化</div><div class="vl">' + signed(gained + lost) + '</div></div></div>' +
          '<div class="card" style="padding:12px"><b>好習慣前三</b><div>' + (freq.good.join('') || '<p class="muted">尚無</p>') + '</div><b>需要改進</b><div>' + (freq.bad.join('') || '<p class="muted">尚無</p>') + '</div></div>' +
          '<h3>分類統計</h3><div class="bars">' + (cats || '<p class="muted">尚無</p>') + '</div>' + settlementCards(settlements)
        : '<h3>' + L.taipeiParts(now).month + ' 月</h3><div class="cal"><i>日</i><i>一</i><i>二</i><i>三</i><i>四</i><i>五</i><i>六</i>' + month + '</div>' + settlementCards(settlements));
  }
  function endOfDayScore(ymd) {
    var ms = Date.parse(ymd + 'T23:00:00+08:00');
    var start = L.weekStartMs(ms);
    var end = Date.parse(ymd + 'T23:59:59+08:00') + 1000;
    var list = L.scoreEventsInRange(state.events, start, end);
    var sum = 0;
    list.forEach(function (e) { sum += +e.points || 0; });
    return (+settings.startScore || 0) + sum;
  }
  function weekChart(days, pts) {
    var min = Math.min.apply(null, pts.concat([900]));
    var max = Math.max.apply(null, pts.concat([1200]));
    var w = 360, h = 200, padX = 18, padTop = 12, padBot = 22;
    function yOf(v) { return padTop + (max - v) / (max - min || 1) * (h - padTop - padBot); }
    var coords = pts.map(function (v, i) {
      var x = padX + i * ((w - padX * 2) / 6);
      return [x, yOf(v)];
    });
    var d = coords.map(function (c, i) { return (i ? 'L' : 'M') + c[0] + ' ' + c[1]; }).join(' ');
    var bands = L.sortedBands(settings);
    var zones = bands.map(function (b, i) {
      var topVal = i === 0 ? max : (bands[i - 1].min == null ? max : +bands[i - 1].min);
      var botVal = b.min == null ? min : Math.max(min, +b.min);
      if (botVal >= topVal) return '';
      var y = yOf(topVal);
      return '<rect x="0" y="' + y + '" width="' + w + '" height="' + Math.max(0, yOf(botVal) - y) + '" fill="' + b.bg + '"></rect>';
    }).join('');
    var names = '一二三四五六日';
    var labels = coords.map(function (c, i) {
      return '<text x="' + c[0] + '" y="' + (h - 6) + '" text-anchor="middle" font-size="11" fill="#8A837A">' + names[i] + '</text>';
    }).join('');
    return '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="本週分數">' + zones + '<path d="' + d + '" fill="none" stroke="#3F3A36" stroke-width="3"></path>' +
      coords.map(function (c) { return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="4" fill="#3F3A36"></circle>'; }).join('') + labels + '</svg>';
  }
  function topItems(start, end) {
    var good = {}, bad = {};
    L.scoreEventsInRange(state.events, start, end).forEach(function (e) {
      var bag = e.points >= 0 ? good : bad;
      bag[e.itemName] = (bag[e.itemName] || 0) + 1;
    });
    function list(bag) {
      return Object.keys(bag).sort(function (a, b) { return bag[b] - bag[a]; }).slice(0, 3).map(function (name) {
        return '<div class="srow"><span>' + esc(name) + '</span><b>×' + bag[name] + '</b></div>';
      });
    }
    return { good: list(good), bad: list(bad) };
  }
  function settlementCards(list) {
    if (!list.length) return '<div class="card settle"><b>還沒有結算過的一週</b><p class="muted">每週日晚上結束後，下週一開始會自動結算。</p></div>';
    return list.slice(0, 8).map(function (e) {
      var band = (settings.bands || []).filter(function (b) { return b.id === e.bandId; })[0];
      var priv = e.privilege ? '<div>特權：' + esc(e.privilege) + '</div>' : (e.bandId === 'gold' ? privilegePicker(e) : '');
      return '<div class="card settle" style="background:' + (band ? band.bg : 'white') + '"><b>' + esc(e.weekId) + ' 那週 · ' + e.score + ' 分</b><div>' + (band ? band.emoji + ' ' + esc(band.name) : '') + ' · 星星 +' + (e.stars || 0) + '</div>' +
        (e.restriction ? '<div>' + esc(e.restriction) + '</div>' : '') + priv + '</div>';
    }).join('');
  }
  function privilegePicker(e) {
    return '<div class="field"><label>選一項上週贏得的特權</label><select data-priv-for="' + esc(e.id) + '"><option value="">請選擇</option>' +
      settings.privileges.map(function (p) { return '<option>' + esc(p) + '</option>'; }).join('') + '</select></div>';
  }
  function monthCalendar(now) {
    var p = L.taipeiParts(now);
    var first = Date.parse(p.year + '-' + (p.month < 10 ? '0' : '') + p.month + '-01T12:00:00+08:00');
    var lead = L.taipeiParts(first).weekday;
    var html = '';
    for (var i = 0; i < lead; i++) html += '<i></i>';
    for (var day = 1; day <= 31; day++) {
      var ymd = p.year + '-' + (p.month < 10 ? '0' : '') + p.month + '-' + (day < 10 ? '0' : '') + day;
      var ms = Date.parse(ymd + 'T12:00:00+08:00');
      if (L.taipeiParts(ms).month !== p.month) break;
      var future = ms > now + 86400000;
      var score = future ? null : endOfDayScore(ymd);
      var band = score == null ? null : bandOf(score);
      html += '<i style="' + (band ? 'background:' + band.bg + ';color:' + band.ink : '') + '">' + day + '</i>';
    }
    return html;
  }

  function viewSettings() {
    var bands = settings.bands.map(function (b, i) {
      return '<div class="srow"><span>' + b.emoji + ' ' + esc(b.name) + '</span><input data-band-min="' + i + '" inputmode="numeric" value="' + (b.min == null ? '' : b.min) + '" style="width:88px"><input data-band-stars="' + i + '" inputmode="numeric" value="' + (b.stars || 0) + '" style="width:64px"></div>';
    }).join('');
    var privs = settings.privileges.map(function (p, i) {
      return '<div class="srow"><span>' + esc(p) + '</span><button data-priv-del="' + i + '">刪</button></div>';
    }).join('');
    var libs = settings.items.map(function (it, i) {
      return '<div class="srow lib-item"><button data-item-move="' + i + '" data-dir="-1">↑</button><button data-item-move="' + i + '" data-dir="1">↓</button><span style="flex:1">' + esc(it.category) + ' · ' + esc(it.name) + '</span><b class="' + (it.points < 0 ? 'dn' : 'up') + '">' + signed(it.points) + '</b><button data-item-del="' + i + '">刪</button></div>';
    }).join('');
    return '<div class="settings"><div class="nav"><h2>設定</h2></div>' +
      field('首頁標題', '<input id="setTitle" value="' + esc(settings.title) + '">') +
      field('孩子名字', '<input id="setChild" value="' + esc(settings.childName) + '">') +
      field('起始分數', '<input id="setStart" inputmode="numeric" value="' + settings.startScore + '">') +
      field('每日扣分上限', '<input id="setCap" inputmode="numeric" value="' + settings.dailyCap + '">') +
      field('幾顆星換禮物', '<input id="setStars" inputmode="numeric" value="' + settings.starCost + '">') +
      field('禮物說明', '<input id="setGift" value="' + esc(settings.giftLabel) + '">') +
      '<h3>分數區間（門檻、星星）</h3>' + bands +
      '<p class="muted">金色建議保持最亮。門檻由高到低，最低那一檔留空代表其餘。</p>' +
      '<h3>特權清單</h3>' + privs + field('', '<input id="newPriv" placeholder="新的特權"><button class="confirm" data-add-priv="1" style="height:44px">加入特權</button>') +
      '<h3>加減分項目庫</h3>' + libs +
      '<div class="card custom"><input id="libName" placeholder="新項目"><input id="libPts" inputmode="numeric" placeholder="分數，扣分請加負號"><select id="libCat">' + ['學習', '作息', '衛生習慣', '品格'].map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</select><button class="confirm" data-add-item="1" style="height:44px">加入項目</button></div>' +
      field('家長 PIN（4 位）', '<input id="setPin" inputmode="numeric" maxlength="4" value="' + esc(settings.pin) + '" placeholder="修改或刪除紀錄時要用">') +
      '<h3>兩支手機同步</h3>' +
      field('Apps Script 網址', '<input id="setUrl" value="' + esc(settings.syncUrl) + '" placeholder="https://script.google.com/macros/s/.../exec">') +
      field('同步密語', '<input id="setToken" value="' + esc(settings.syncToken) + '">') +
      '<button class="confirm" data-sync="1">立即同步</button>' +
      '<div class="cta-row"><button class="cta plus" data-export="json">匯出 JSON</button><button class="cta minus" data-export="csv">匯出 CSV</button></div>' +
      '<label class="confirm" style="display:flex;align-items:center;justify-content:center">匯入 JSON<input id="importFile" type="file" accept="application/json" hidden></label></div>';
  }
  function field(label, inner) { return '<div class="field"><label>' + label + '</label>' + inner + '</div>'; }

  function commitScore(name, points, category, reason, itemId, alsoSave) {
    var ts = nowIso();
    var prepared = L.prepareScore(state.events, settings, points, ts);
    if (!prepared.points && points < 0) { toast(prepared.warning || '今天不能再扣了'); return; }
    if (prepared.warning) toast(prepared.warning);
    state.events.push({
      id: uuid(), type: 'score', ts: ts, updatedAt: ts, deviceId: deviceId(), recorder: recorder(),
      itemId: itemId || '', itemName: name, category: category || '其他', points: prepared.points, reason: reason || '', deleted: false
    });
    if (alsoSave && name) {
      settings.items.push({ id: uuid(), category: category || addCat, name: name, points: addSign * Math.abs(+custom.points || points) });
      touchSettings();
    }
    saveLocal();
    pickedId = '';
    custom = { name: '', points: 5, reason: '', save: false };
    screen = 'home';
    render();
    syncNow();
  }

  document.body.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-nav],[data-go-add],[data-sign],[data-cat],[data-pick],[data-confirm-add],[data-rec],[data-edit-title],[data-sync],[data-redeem],[data-event],[data-quick],[data-ov],[data-export],[data-add-priv],[data-add-item],[data-item-del],[data-item-move],[data-priv-del],[data-pin-ok],[data-close],[data-do-delete],[data-do-save-edit]');
    if (!t) return;
    if (t.dataset.nav) { screen = t.dataset.nav; render(); return; }
    if (t.dataset.goAdd) { addSign = +t.dataset.goAdd; screen = 'add'; render(); return; }
    if (t.dataset.sign) { addSign = +t.dataset.sign; pickedId = ''; render(); return; }
    if (t.dataset.cat) { addCat = t.dataset.cat; pickedId = ''; render(); return; }
    if (t.dataset.pick) { pickedId = t.dataset.pick; render(); return; }
    if (t.dataset.rec) { localStorage.setItem(REC_KEY, t.dataset.rec); render(); return; }
    if (t.dataset.editTitle) { startTitleEdit(); return; }
    if (t.dataset.sync) { syncNow(true); return; }
    if (t.dataset.redeem) { redeem(); return; }
    if (t.dataset.quick) { quickAdd(t.dataset.quick); return; }
    if (t.dataset.confirmAdd) { confirmAdd(); return; }
    if (t.dataset.event) { askPin(function () { openEvent(t.dataset.event); }); return; }
    if (t.dataset.ov) { overview = t.dataset.ov; render(); return; }
    if (t.dataset.export) { exportFile(t.dataset.export); return; }
    if (t.dataset.addPriv) { addPriv(); return; }
    if (t.dataset.addItem) { addLibItem(); return; }
    if (t.dataset.itemDel) { settings.items.splice(+t.dataset.itemDel, 1); touchSettings(); saveLocal(); render(); syncNow(); return; }
    if (t.dataset.itemMove) { moveItem(+t.dataset.itemMove, +t.dataset.dir); return; }
    if (t.dataset.privDel) { settings.privileges.splice(+t.dataset.privDel, 1); touchSettings(); saveLocal(); render(); syncNow(); return; }
    if (t.dataset.close) { modal = null; render(); return; }
    if (t.dataset.pinOk) { submitPin(); return; }
    if (t.dataset.doDelete) { doDelete(); return; }
    if (t.dataset.doSaveEdit) { doSaveEdit(); return; }
  });
  document.body.addEventListener('change', function (ev) {
    var t = ev.target;
    if (t.id === 'setTitle') return setTextSetting('title', t.value);
    if (t.id === 'setChild') return setTextSetting('childName', t.value);
    if (t.id === 'setStart') return setNumSetting('startScore', t.value);
    if (t.id === 'setCap') return setNumSetting('dailyCap', Math.abs(+t.value || 0));
    if (t.id === 'setStars') return setNumSetting('starCost', Math.max(1, +t.value || 8));
    if (t.id === 'setGift') return setTextSetting('giftLabel', t.value);
    if (t.id === 'setPin') return setTextSetting('pin', t.value.replace(/\D/g, '').slice(0, 4));
    if (t.id === 'setUrl') return setTextSetting('syncUrl', t.value.trim());
    if (t.id === 'setToken') return setTextSetting('syncToken', t.value.trim());
    if (t.dataset.bandMin != null) { settings.bands[+t.dataset.bandMin].min = t.value === '' ? null : +t.value; touchSettings(); saveLocal(); syncNow(); return; }
    if (t.dataset.bandStars != null) { settings.bands[+t.dataset.bandStars].stars = +t.value || 0; touchSettings(); saveLocal(); syncNow(); return; }
    if (t.dataset.privFor) {
      var evn = state.events.filter(function (e) { return e.id === t.dataset.privFor; })[0];
      if (evn) { evn.privilege = t.value; evn.updatedAt = nowIso(); saveLocal(); render(); syncNow(); }
    }
    if (t.id === 'importFile' && t.files[0]) importJson(t.files[0]);
    if (t.id === 'cName') custom.name = t.value;
    if (t.id === 'cPts') custom.points = Math.abs(+t.value || 0);
    if (t.id === 'cReason') custom.reason = t.value;
    if (t.id === 'cSave') custom.save = t.checked;
  });

  function setTextSetting(key, value) { settings[key] = value; touchSettings(); saveLocal(); syncNow(); }
  function setNumSetting(key, value) { settings[key] = +value || 0; touchSettings(); saveLocal(); render(); syncNow(); }
  function startTitleEdit() {
    var btn = document.getElementById('titleBtn');
    if (!btn) return;
    btn.innerHTML = '<input id="titleInline" value="' + esc(settings.title) + '">';
    var input = document.getElementById('titleInline');
    var done = false;
    function commit() {
      if (done) return;
      done = true;
      setTextSetting('title', input.value.trim() || L.defaultSettings().title);
      render();
    }
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') input.blur(); });
    input.addEventListener('blur', commit);
    input.focus();
    input.select();
  }
  function confirmAdd() {
    readCustom();
    if (pickedId) {
      var it = settings.items.filter(function (x) { return x.id === pickedId; })[0];
      if (!it) return;
      commitScore(it.name, it.points, it.category, custom.reason, it.id, false);
      return;
    }
    if (!custom.name) { toast('請選一個項目，或填自訂名稱'); return; }
    commitScore(custom.name, addSign * Math.abs(+custom.points || 0), addCat, custom.reason, '', custom.save);
  }
  function readCustom() {
    var n = document.getElementById('cName');
    if (!n) return;
    custom.name = n.value;
    custom.points = Math.abs(+(document.getElementById('cPts').value) || 0);
    custom.reason = document.getElementById('cReason').value;
    custom.save = document.getElementById('cSave').checked;
  }
  function quickAdd(id) {
    var it = settings.items.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    commitScore(it.name, it.points, it.category, '', it.id, false);
  }
  function redeem() {
    var stars = L.starBalance(state.events, settings.starCost);
    if (stars < settings.starCost) return;
    var ts = nowIso();
    state.events.push({ id: uuid(), type: 'redeem', ts: ts, updatedAt: ts, deviceId: deviceId(), recorder: recorder(), itemName: '兌換' + settings.giftLabel, points: 0, stars: settings.starCost, reason: '', deleted: false });
    saveLocal();
    toast('已兌換，星星 −' + settings.starCost);
    render();
    syncNow();
  }
  function askPin(next) {
    if (!settings.pin) { toast('請先到設定裡設定 4 位家長 PIN'); screen = 'settings'; render(); return; }
    modal = { html: '<div class="sheet"><h3>家長 PIN</h3><input id="pinInput" inputmode="numeric" maxlength="4" placeholder="4 位數字"><div class="cta-row"><button class="cta minus" data-close="1">取消</button><button class="cta plus" data-pin-ok="1">確定</button></div></div>', next: next };
    render();
    setTimeout(function () { var el = document.getElementById('pinInput'); if (el) el.focus(); }, 30);
  }
  function submitPin() {
    var val = (document.getElementById('pinInput') || {}).value || '';
    if (val !== settings.pin) { toast('PIN 不對'); return; }
    var next = modal && modal.next;
    modal = null;
    if (next) next();
  }
  function openEvent(id) {
    var e = state.events.filter(function (x) { return x.id === id; })[0];
    if (!e) return;
    modal = { html: '<div class="sheet"><h3>修改紀錄</h3><input id="edName" value="' + esc(e.itemName) + '"><input id="edPts" inputmode="numeric" value="' + e.points + '"><input id="edReason" value="' + esc(e.reason || '') + '"><div class="cta-row"><button class="cta minus" data-do-delete="1" data-id="' + esc(e.id) + '">刪除</button><button class="cta plus" data-do-save-edit="1" data-id="' + esc(e.id) + '">儲存</button></div><button data-close="1">取消</button></div>', eventId: e.id };
    render();
  }
  function eventById(id) { return state.events.filter(function (e) { return e.id === id; })[0]; }
  function doDelete() {
    var e = eventById(modal.eventId);
    if (e) { e.deleted = true; e.updatedAt = nowIso(); }
    modal = null;
    saveLocal();
    render();
    syncNow();
  }
  function doSaveEdit() {
    var e = eventById(modal.eventId);
    if (e) {
      e.itemName = document.getElementById('edName').value;
      e.points = +document.getElementById('edPts').value || 0;
      e.reason = document.getElementById('edReason').value;
      e.updatedAt = nowIso();
    }
    modal = null;
    saveLocal();
    render();
    syncNow();
  }
  function addPriv() {
    var v = document.getElementById('newPriv').value.trim();
    if (!v) return;
    settings.privileges.push(v);
    touchSettings();
    saveLocal();
    render();
    syncNow();
  }
  function addLibItem() {
    var name = document.getElementById('libName').value.trim();
    var pts = +document.getElementById('libPts').value || 0;
    if (!name || !pts) { toast('請填名稱和分數'); return; }
    settings.items.push({ id: uuid(), category: document.getElementById('libCat').value, name: name, points: pts });
    touchSettings();
    saveLocal();
    render();
    syncNow();
  }
  function moveItem(index, dir) {
    var j = index + dir;
    if (j < 0 || j >= settings.items.length) return;
    var tmp = settings.items[index];
    settings.items[index] = settings.items[j];
    settings.items[j] = tmp;
    touchSettings();
    saveLocal();
    render();
    syncNow();
  }
  function exportFile(kind) {
    var blob, name;
    if (kind === 'csv') {
      var lines = ['日期,時間,項目,分數,原因,記錄人'];
      state.events.filter(function (e) { return !e.deleted && (!e.type || e.type === 'score'); }).forEach(function (e) {
        lines.push([L.dayKey(Date.parse(e.ts)), fmtTime(e.ts), e.itemName, e.points, e.reason || '', e.recorder || ''].map(csv).join(','));
      });
      blob = new Blob([lines.join('\n')], { type: 'text/csv' });
      name = 'scoreboard.csv';
    } else {
      blob = new Blob([JSON.stringify({ settings: settings, events: state.events }, null, 2)], { type: 'application/json' });
      name = 'scoreboard.json';
    }
    shareOrDownload(blob, name);
  }
  function csv(s) { s = String(s == null ? '' : s); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function shareOrDownload(blob, filename) {
    var file = new File([blob], filename, { type: blob.type });
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: filename }).catch(function () { download(blob, filename); });
      return;
    }
    download(blob, filename);
  }
  function download(blob, filename) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  }
  function importJson(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        if (data.events) state.events = L.mergeEvents(state.events, data.events);
        if (data.settings) settings = state.settings = L.mergeSettings(settings, data.settings);
        saveLocal();
        toast('已匯入');
        render();
        syncNow();
      } catch (e) { toast('這個檔案讀不了'); }
    };
    reader.readAsText(file);
  }

  function syncNow(manual) {
    if (!settings.syncUrl || !settings.syncToken) { syncState = 'unset'; if (manual) toast('請先在設定貼上同步網址和密語'); return; }
    syncState = 'syncing';
    var payload = JSON.stringify({ token: settings.syncToken, events: state.events, settings: settings });
    fetch(settings.syncUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: payload })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data || data.ok === false) throw new Error((data && data.error) || 'sync');
        if (data.events) state.events = L.mergeEvents(state.events, data.events);
        if (data.settings) settings = state.settings = L.mergeSettings(settings, data.settings);
        var extra = L.ensureSettlements(state.events, settings, Date.now());
        if (extra.length) state.events = state.events.concat(extra);
        saveLocal();
        syncState = 'ok';
        render();
      })
      .catch(function () { syncState = navigator.onLine ? 'error' : 'offline'; render(); if (manual) toast('現在同步不了，已先存在這台手機'); });
  }
  window.addEventListener('online', function () { syncNow(); });
  window.addEventListener('resize', noteLayout);
  window.addEventListener('orientationchange', noteLayout);
  function noteLayout() {
    var w = window.innerWidth;
    var h = window.innerHeight;
    var mode = (w >= 1080 && w > h) ? 'pad-land' : (w >= 700 && h >= 700) ? 'pad-port' : 'phone';
    document.documentElement.setAttribute('data-layout', mode);
  }

  noteLayout();
  boot();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
  }
})();
