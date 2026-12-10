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
  var syncError = '';
  var syncAt = '';
  var calOpen = false;
  var showOldVersions = false;
  var logPicking = false;
  var logSelected = {};
  var libOpen = {};
  try { libOpen = JSON.parse(localStorage.getItem('scoreboard.libOpen') || '{}') || {}; } catch (e1) { libOpen = {}; }
  var calMonth = '';
  var modal = null;
  var lastBandId = null;
  var lastGauge = null;
  var lastSyncTap = 0;
  try {
    var syncMeta = JSON.parse(localStorage.getItem('scoreboard.syncMeta') || 'null');
    if (syncMeta) {
      if (syncMeta.state) syncState = syncMeta.state;
      syncError = syncMeta.error || '';
      syncAt = syncMeta.at || '';
    }
  } catch (e) {}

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
    (fresh.settings.bands || []).forEach(function (b) {
      var match = base.bands.filter(function (d) { return d.id === b.id; })[0];
      if (!match) return;
      b.color = match.color;
      b.bg = match.bg;
      b.ink = match.ink;
    });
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
  function toast(msg, ms) {
    var el = document.getElementById('toast');
    el.hidden = false;
    el.textContent = msg;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.hidden = true; }, ms || 2800);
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

  var homeOpen = false;
  var meteorPlayed = false;
  var jarFrom = null;
  var fx = { stop: false, raf: 0, meteor: 0 };
  function render() {
    syncRenderPending = false;
    var entering = screen === 'home' && !homeOpen;
    if (screen !== 'home') {
      homeOpen = false;
      meteorPlayed = false;
      jarFrom = null;
      stopFx();
    } else if (entering) {
      meteorPlayed = false;
      var actualStars = L.starBalance(state.events, settings.starCost);
      var seenRaw = localStorage.getItem('scoreboard.starsSeen');
      var seen = seenRaw == null ? null : +seenRaw;
      jarFrom = (seen != null && actualStars > seen) ? seen : null;
    }
    document.getElementById('rail').innerHTML = navHtml(true);
    document.getElementById('tabs').innerHTML = navHtml(false);
    var main = document.getElementById('main');
    var band = bandOf(L.weekScore(state.events, settings, Date.now()));
    document.body.style.background = '';
    document.body.classList.remove('home-band-gold', 'home-band-pink', 'home-band-blue', 'home-band-purple', 'home-band-grey');
    if (screen === 'home' && band) document.body.classList.add('home-band-' + band.id);
    if (screen === 'home') main.innerHTML = viewHome();
    else if (screen === 'add') main.innerHTML = viewAdd();
    else if (screen === 'log') main.innerHTML = viewLog();
    else if (screen === 'overview') main.innerHTML = viewOverview();
    else main.innerHTML = viewSettings();
    if (screen === 'home') homeOpen = true;
    var modalEl = document.getElementById('modal');
    modalEl.hidden = !modal;
    modalEl.innerHTML = modal ? modal.html : '';
    placeGauges(false);
    requestAnimationFrame(function () {
      placeGauges(true);
      if (screen === 'home') beginHomeFx();
    });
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
    var todayY = L.dayKey(now);
    var recent = state.events.filter(function (e) {
      return !e.deleted && (!e.type || e.type === 'score') && L.dayKey(Date.parse(e.ts)) === todayY;
    }).sort(function (a, b) { return Date.parse(b.ts) - Date.parse(a.ts); });
    var prev = previousSettlement(now);
    var chip = privilegeChip(prev);
    var hint = '已在最高區間';
    if (next && next.min != null) hint = '再 ' + (next.min - score) + ' 分就到 ' + next.emoji + ' ' + next.name;
    var fraction = L.gaugeFraction(score, settings);
    var fromGauge = lastGauge == null ? 0 : lastGauge;
    var celebrate = '';
    if (band && lastBandId && (band.id === 'pink' || band.id === 'gold')) {
      var rank = { grey: 0, purple: 1, blue: 2, pink: 3, gold: 4 };
      if ((rank[band.id] || 0) > (rank[lastBandId] || 0)) celebrate = ' just-reached';
    }
    lastBandId = band ? band.id : lastBandId;
    lastGauge = fraction;
    var shownStars = (!meteorPlayed && jarFrom != null) ? jarFrom : stars;
    var quick = settings.items.filter(function (it) { return it.points > 0; }).slice(0, 6).map(function (it) {
      return '<button class="item-card" data-quick="' + esc(it.id) + '"><b>' + esc(it.name) + '</b><span class="pts up">+' + it.points + '</span></button>';
    }).join('');
    return '<div class="home"><div class="home-primary"><div class="home-top"><div><div class="kicker">' + esc(fmtDay(L.dayKey(now))) + '</div>' +
      '<button class="title-btn" id="titleBtn" data-edit-title="1">' + esc(settings.title) + '</button></div>' +
      '<button class="sync-pill' + (syncState === 'ok' || syncState === 'unset' ? '' : ' warn') + '" data-sync="1"><i class="sync-dot"></i>' + syncLabel() + '</button></div>' +
      '<div class="hero hero-' + band.id + celebrate + '"><div class="hero-main"><div class="score">' + score + '</div>' +
      '<div class="band-hero"><div class="band-emoji">' + band.emoji + '</div><div><div class="band-title">' + esc(band.name) + '</div><div class="band-sub">' + esc(band.label) + ' · ' + bandRange(band) + '</div></div></div>' +
      (chip ? '<div class="priv-chip">' + chip + '</div>' : '') +
      '<div class="prog-hint">' + hint + '</div></div>' + gaugeHtml(band, fraction, fromGauge, score) + '</div>' +
      weekStripHtml(now) + monthCalHtml(now) +
      jarHtml(shownStars, stars) + '</div>' +
      '<div class="home-secondary"><div class="card today-card"><div><div class="tl">今天淨變化</div><div class="ts">已記錄 ' + today.count + ' 筆</div></div><div><div class="net ' + (today.net >= 0 ? 'up' : 'dn') + '">' + signed(today.net) + '</div><div class="cap-mini">已扣 ' + today.deducted + ' / −' + settings.dailyCap + '</div></div></div>' +
      '<div class="cta-row"><button class="cta plus" data-go-add="1">＋ 加分</button><button class="cta minus" data-go-add="-1">－ 扣分</button></div>' +
      '<div class="quick-grid">' + quick + '</div>' +
      '<div class="recent-head">今日紀錄 <button data-nav="log">全部</button></div><div class="card today-list">' + (recent.length ? recent.map(swipeRow).join('') : '<div class="entry"><div class="ename">今天還沒有紀錄</div></div>') + '</div></div></div>';
  }

  function jarHtml(shown, actual) {
    var cost = settings.starCost || 8;
    var need = cost - (shown % cost);
    if (shown > 0 && shown % cost === 0) need = 0;
    var glyphs = '';
    var n = Math.max(0, Math.min(shown, cost));
    for (var i = 0; i < n; i++) glyphs += '<i>⭐</i>';
    var h = cost ? Math.round(n / cost * 100) : 0;
    return '<div class="card star-jar"><div class="jar" aria-hidden="true"><div class="jar-neck"></div><div class="jar-body"><div class="jar-fill" id="jarFill" style="height:' + h + '%"></div><div class="jar-stars" id="jarStars">' + glyphs + '</div><div class="jar-shine"></div></div></div><div class="star-meta"><b>星星收集器</b><span id="starCount">' + shown + ' / ' + cost + '</span><span id="starHint">' + (need === 0 ? '可以換禮物了' : '再集 ' + need + ' 顆可換' + esc(settings.giftLabel)) + '</span></div>' +
      (actual >= cost ? '<button class="redeem" data-redeem="1">兌換</button>' : '') + '</div>';
  }
  function paintJar(n) {
    var cost = settings.starCost || 8;
    var count = document.getElementById('starCount');
    if (count) count.textContent = n + ' / ' + cost;
    var fill = document.getElementById('jarFill');
    var shown = Math.max(0, Math.min(n, cost));
    if (fill) fill.style.height = (cost ? Math.round(shown / cost * 100) : 0) + '%';
    var box = document.getElementById('jarStars');
    if (box) {
      var glyphs = '';
      for (var i = 0; i < shown; i++) glyphs += '<i>⭐</i>';
      box.innerHTML = glyphs;
    }
    var hint = document.getElementById('starHint');
    if (hint) {
      var need = cost - (n % cost);
      if (n > 0 && n % cost === 0) need = 0;
      hint.textContent = need === 0 ? '可以換禮物了' : '再集 ' + need + ' 顆可換' + settings.giftLabel;
    }
  }
  function settleStars() {
    var actual = L.starBalance(state.events, settings.starCost);
    localStorage.setItem('scoreboard.starsSeen', String(actual));
    jarFrom = null;
    meteorPlayed = true;
    paintJar(actual);
  }
  function tickStars(from, to) {
    var n = from;
    function step() {
      if (n < to) n += 1;
      paintJar(n);
      if (n < to) fx.tick = setTimeout(step, 240);
      else localStorage.setItem('scoreboard.starsSeen', String(to));
    }
    step();
  }
  function stopFx() {
    fx.stop = true;
    if (fx.raf) cancelAnimationFrame(fx.raf);
    if (fx.meteor) cancelAnimationFrame(fx.meteor);
    if (fx.tick) clearTimeout(fx.tick);
    fx.raf = 0;
    fx.meteor = 0;
    fx.tick = 0;
  }
  function fitCanvas(canvas, host) {
    var rect = host.getBoundingClientRect();
    var w = Math.max(1, Math.floor(rect.width));
    var h = Math.max(1, Math.floor(rect.height));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    return { w: w, h: h };
  }
  function startFireworks(host) {
    var canvas = document.createElement('canvas');
    canvas.className = 'fx-canvas';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d');
    var parts = [];
    var last = 0;
    function burst(w, h) {
      var cx = w * (0.22 + Math.random() * 0.56);
      var cy = h * (0.18 + Math.random() * 0.4);
      var colors = ['#FFE08A', '#F6C945', '#FFF6C4', '#E8B423', '#FFD6E4', '#FFFFFF'];
      for (var i = 0; i < 12; i++) {
        var a = (Math.PI * 2 * i) / 12;
        var sp = 0.45 + (i % 3) * 0.18;
        parts.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, color: colors[i % colors.length] });
      }
    }
    function frame(t) {
      if (fx.stop || !canvas.isConnected) return;
      if (document.hidden) { fx.raf = requestAnimationFrame(frame); return; }
      var size = fitCanvas(canvas, host);
      if (!last) last = t - 3600;
      if (t - last > 4600) { burst(size.w, size.h); last = t; }
      ctx.clearRect(0, 0, size.w, size.h);
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.01;
        p.life -= 0.014;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        ctx.globalAlpha = Math.max(0, p.life) * 0.85;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (parts.length > 24) parts.splice(0, parts.length - 24);
      fx.raf = requestAnimationFrame(frame);
    }
    fx.raf = requestAnimationFrame(frame);
  }
  function startHearts(host) {
    var wrap = document.createElement('div');
    wrap.className = 'hearts';
    wrap.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 5; i++) wrap.appendChild(document.createElement('i'));
    host.appendChild(wrap);
  }
  function startMeteor() {
    var host = document.querySelector('.home-primary');
    var jar = document.querySelector('.jar-neck');
    if (!host || !jar) { settleStars(); return; }
    var canvas = document.createElement('canvas');
    canvas.className = 'fx-canvas meteor-canvas';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d');
    var started = 0;
    function frame(t) {
      if (fx.stop || !canvas.isConnected) return;
      if (document.hidden) { fx.meteor = requestAnimationFrame(frame); return; }
      var size = fitCanvas(canvas, host);
      var hostRect = host.getBoundingClientRect();
      var neck = jar.getBoundingClientRect();
      var tx = neck.left + neck.width / 2 - hostRect.left;
      var ty = neck.top + neck.height / 2 - hostRect.top;
      if (!started) started = t;
      var p = Math.min(1, (t - started) / 900);
      var ease = 1 - Math.pow(1 - p, 2);
      var x0 = size.w * 0.08;
      var y0 = 12;
      var x = x0 + (tx - x0) * ease;
      var y = y0 + (ty - y0) * ease;
      ctx.clearRect(0, 0, size.w, size.h);
      for (var i = 6; i >= 0; i--) {
        var k = Math.max(0, p - i * 0.03);
        var e = 1 - Math.pow(1 - k, 2);
        ctx.globalAlpha = (1 - i / 7) * 0.8;
        ctx.fillStyle = i === 0 ? '#FFF6C4' : '#E8B423';
        ctx.beginPath();
        ctx.arc(x0 + (tx - x0) * e, y0 + (ty - y0) * e, i === 0 ? 4 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (p >= 1) {
        var actual = L.starBalance(state.events, settings.starCost);
        var from = jarFrom == null ? actual : jarFrom;
        jarFrom = null;
        if (from < actual) tickStars(from, actual);
        else settleStars();
        canvas.remove();
        return;
      }
      fx.meteor = requestAnimationFrame(frame);
    }
    fx.meteor = requestAnimationFrame(frame);
  }
  function beginHomeFx() {
    fx.stop = true;
    if (fx.raf) cancelAnimationFrame(fx.raf);
    if (fx.meteor) cancelAnimationFrame(fx.meteor);
    fx.raf = 0;
    fx.meteor = 0;
    var old = document.querySelectorAll('.fx-canvas, .hearts');
    for (var i = 0; i < old.length; i++) old[i].remove();
    fx.stop = false;
    if (screen !== 'home') return;
    if (document.hidden) {
      if (!meteorPlayed) settleStars();
      return;
    }
    var hero = document.querySelector('.hero');
    if (hero && hero.classList.contains('hero-gold')) startFireworks(hero);
    if (hero && hero.classList.contains('hero-pink')) startHearts(hero);
    if (!meteorPlayed) {
      meteorPlayed = true;
      startMeteor();
    }
  }
  function gaugeHtml(current, fraction, from, score) {
    var bands = L.sortedBands(settings).slice().reverse();
    var segs = bands.map(function (b) {
      var on = current && b.id === current.id ? ' on' : '';
      var bg = b.id === 'gold' ? '' : ' style="background:' + b.color + '"';
      return '<i class="gseg gseg-' + b.id + on + '"' + bg + '></i>';
    }).join('');
    var labels = bands.map(function (b) {
      var on = current && b.id === current.id ? ' on' : '';
      var mark = b.min == null ? '其餘' : String(b.min);
      return '<span class="glab' + on + '"><b>' + b.emoji + ' ' + esc(b.label) + '</b><i>' + mark + '</i></span>';
    }).join('');
    var pct = Math.round(fraction * 1000) / 10;
    var fromPct = Math.round((from || 0) * 1000) / 10;
    var ink = current ? current.ink : '#3F3A36';
    var bg = current ? current.color : '#3F3A36';
    return '<div class="gauge" role="img" aria-label="分數階梯，由灰到金"><div class="gauge-scale"><div class="gauge-tube"><div class="gauge-segs">' + segs + '</div><div class="gauge-fill" data-from="' + fromPct + '" data-gauge="' + pct + '"></div></div><div class="gauge-marker" data-from="' + fromPct + '" data-gauge="' + pct + '" style="color:' + ink + '"><i class="gauge-arrow" style="border-right-color:' + bg + ';border-bottom-color:' + bg + '"></i><b style="background:' + bg + '">' + score + '</b></div></div><div class="gauge-labels">' + labels + '</div></div>';
  }
  function gaugeHorizontal() { return window.matchMedia('(max-width: 520px)').matches; }
  function placeGauges(useTarget) {
    var horizontal = gaugeHorizontal();
    var gauges = document.querySelectorAll('.gauge');
    for (var g = 0; g < gauges.length; g++) gauges[g].classList.toggle('is-horizontal', horizontal);
    var nodes = document.querySelectorAll('.gauge-fill, .gauge-marker');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var value = (useTarget ? el.getAttribute('data-gauge') : (el.getAttribute('data-from') || el.getAttribute('data-gauge'))) + '%';
      var marker = el.classList.contains('gauge-marker');
      if (horizontal) {
        if (marker) { el.style.bottom = 'auto'; el.style.left = value; }
        else { el.style.height = '100%'; el.style.width = value; }
      } else if (marker) { el.style.left = ''; el.style.bottom = value; }
      else { el.style.width = ''; el.style.height = value; }
    }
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
    var note = e.reason || e.note || '';
    return '<button class="entry" data-event="' + esc(e.id) + '"><div class="etime">' + fmtTime(e.ts) + '</div><div class="ename">' + esc(e.itemName || e.item || '') + (note ? '<div class="run">' + esc(note) + '</div>' : '') + '</div><div class="epts ' + (up ? 'up' : 'dn') + '">' + signed(e.points) + '</div><div class="who ' + whoClass(e.recorder) + '">' + whoShort(e.recorder) + '</div></button>';
  }
  function swipeRow(e) {
    return '<div class="swipe-row" data-swipe="' + esc(e.id) + '"><div class="swipe-front">' + entryHtml(e) + '</div><button type="button" class="swipe-del" data-swipe-del="' + esc(e.id) + '">刪除</button></div>';
  }
  function closeSwipes(except) {
    var rows = document.querySelectorAll('.swipe-row');
    for (var i = 0; i < rows.length; i++) {
      if (rows[i] === except) continue;
      rows[i].classList.remove('open', 'dragging');
      var front = rows[i].querySelector('.swipe-front');
      if (front) front.style.transform = '';
    }
  }
  function dayScoreIds(ymd) {
    return state.events.filter(function (e) {
      return !e.deleted && (!e.type || e.type === 'score') && L.dayKey(Date.parse(e.ts)) === ymd;
    }).map(function (e) { return e.id; });
  }
  function toggleDay(ymd) {
    var ids = dayScoreIds(ymd);
    var allOn = ids.length && ids.every(function (id) { return logSelected[id]; });
    ids.forEach(function (id) { logSelected[id] = !allOn; });
    render();
  }
  function selectedIds() {
    return Object.keys(logSelected).filter(function (id) {
      var e = eventById(id);
      return logSelected[id] && e && !e.deleted;
    });
  }
  function batchDelete() {
    var ids = selectedIds();
    if (!ids.length) { toast('請先勾選要刪除的紀錄'); return; }
    askPin(function () {
      modal = {
        kind: 'delete',
        html: '<div class="sheet"><h3>確定刪除？</h3><p>將刪除 ' + ids.length + ' 筆紀錄。分數、星星和日曆會跟著重算。</p><div class="cta-row"><button type="button" class="cta" data-close="1">取消</button><button type="button" class="danger-btn" data-confirm-del="1">刪除</button></div></div>',
        run: function () {
          var stamp = nowIso();
          ids.forEach(function (id) {
            var e = eventById(id);
            if (!e || e.deleted) return;
            e.deleted = true;
            e.updatedAt = stamp;
          });
          logSelected = {};
          logPicking = false;
          saveLocal();
          render();
          syncNow();
        }
      };
      render();
    });
  }
  function startSwipeDelete(id) {
    closeSwipes();
    askPin(function () {
      var e = eventById(id);
      if (!e) return;
      modal = {
        kind: 'delete',
        html: '<div class="sheet"><h3>確定刪除？</h3><p>刪掉「' + esc(e.itemName || '') + '」' + signed(e.points) + '。</p><div class="cta-row"><button type="button" class="cta" data-close="1">取消</button><button type="button" class="danger-btn" data-confirm-del="1">刪除</button></div></div>',
        run: function () {
          e.deleted = true;
          e.updatedAt = nowIso();
          saveLocal();
          render();
          syncNow();
        }
      };
      render();
    });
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
        var n = todayItemCount(it.id);
        return '<button class="item-card' + (pickedId === it.id ? ' on' : '') + '" data-pick="' + esc(it.id) + '">' +
          (n ? '<span class="count-badge">' + n + '</span>' : '') +
          '<b>' + esc(it.name) + '</b><span class="pts ' + (it.points > 0 ? 'up' : 'dn') + '">' + signed(it.points) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="card custom"><h3 style="margin:0">自訂' + (addSign > 0 ? '加分' : '扣分') + '</h3>' +
      '<input id="cName" placeholder="項目" value="' + esc(custom.name) + '">' +
      '<input id="cPts" inputmode="numeric" placeholder="分數" value="' + esc(custom.points) + '">' +
      '<label class="check"><input type="checkbox" id="cSave"' + (custom.save ? ' checked' : '') + '> 加入項目庫</label></div>' +
      '<div class="field"><label>備註（可空白）</label><input id="noteField" placeholder="這筆紀錄的備註" value="' + esc(custom.reason) + '"></div>' +
      '<button class="confirm" data-confirm-add="1">確認' + (addSign > 0 ? '加分' : '扣分') + '</button>';
  }

  function viewLog() {
    var groups = {};
    state.events.filter(function (e) { return !e.deleted && (!e.type || e.type === 'score'); }).forEach(function (e) {
      var d = L.dayKey(Date.parse(e.ts));
      (groups[d] = groups[d] || []).push(e);
    });
    var days = Object.keys(groups).sort().reverse();
    var chosen = Object.keys(logSelected).filter(function (id) { return logSelected[id]; }).length;
    var tools = '<button type="button" data-log-pick="1">' + (logPicking ? '完成' : '選取') + '</button>' +
      (logPicking ? '<button type="button" class="danger-btn" data-log-delete="1"' + (chosen ? '' : ' disabled') + '>刪除 ' + chosen + ' 筆</button>' : '');
    if (!days.length) return '<div class="nav"><h2>紀錄</h2>' + tools + '</div><p class="muted">還沒有紀錄。</p>';
    return '<div class="nav"><h2>紀錄</h2><span class="log-tools">' + tools + '</span></div>' + days.map(function (d) {
      var rows = groups[d].slice().sort(function (a, b) { return Date.parse(a.ts) - Date.parse(b.ts); });
      var allOn = rows.every(function (e) { return logSelected[e.id]; });
      var head = '<div class="day-head"><h3>' + esc(fmtDay(d)) + '</h3>' +
        (logPicking ? '<button type="button" class="day-all" data-day-all="' + d + '">' + (allOn ? '取消全選' : '全選本日') + '</button>' : '') + '</div>';
      return '<div class="day-group">' + head + '<div class="card">' + rows.map(function (e) {
        if (!logPicking) return entryHtml(e);
        var on = !!logSelected[e.id];
        return '<div class="entry pick-row"><button type="button" class="log-box' + (on ? ' on' : '') + '" data-log-check="' + esc(e.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + (on ? '✓' : '') + '</button>' +
          '<div class="etime">' + fmtTime(e.ts) + '</div><div class="ename">' + esc(e.itemName || '') + (e.reason ? '<div class="run">' + esc(e.reason) + '</div>' : '') + '</div><div class="epts ' + ((+e.points || 0) >= 0 ? 'up' : 'dn') + '">' + signed(e.points) + '</div><div class="who ' + whoClass(e.recorder) + '">' + whoShort(e.recorder) + '</div></div>';
      }).join('') + '</div></div>';
    }).join('') + '<p class="muted">' + (logPicking ? '可勾選多筆，或按全選本日。' : '點一筆可修改或刪除（需要家長 PIN）。') + '</p>';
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
    var span = overviewSpan(now);
    var rare = rareCard(span.start, span.end);
    return '<div class="nav"><h2>總覽</h2><div class="seg"><button data-ov="week" class="' + (overview === 'week' ? 'on' : '') + '">本週</button><button data-ov="month" class="' + (overview === 'month' ? 'on' : '') + '">本月</button></div></div>' +
      (overview === 'week'
        ? weekChart(days, pts) + '<div class="stats"><div class="stat"><div class="lb">本週加分</div><div class="vl up">+' + gained + '</div></div><div class="stat"><div class="lb">本週扣分</div><div class="vl dn">' + lost + '</div></div><div class="stat"><div class="lb">淨變化</div><div class="vl">' + signed(gained + lost) + '</div></div></div>' +
          '<div class="card" style="padding:12px"><b>好習慣前三</b><div>' + (freq.good.join('') || '<p class="muted">尚無</p>') + '</div><b>需要改進</b><div>' + (freq.bad.join('') || '<p class="muted">尚無</p>') + '</div></div>' +
          rare +
          '<h3>分類統計</h3><div class="bars">' + (cats || '<p class="muted">尚無</p>') + '</div>' + settlementCards(settlements)
        : '<h3>' + L.taipeiParts(now).month + ' 月</h3><div class="cal"><i>日</i><i>一</i><i>二</i><i>三</i><i>四</i><i>五</i><i>六</i>' + month + '</div>' + rare + settlementCards(settlements));
  }
  function overviewSpan(now) {
    if (overview !== 'month') return { start: L.weekStartMs(now), end: L.weekEndMs(now) };
    var p = L.taipeiParts(now);
    var month = (p.month < 10 ? '0' : '') + p.month;
    var start = Date.parse(p.year + '-' + month + '-01T00:00:00+08:00');
    var nextYear = p.month === 12 ? p.year + 1 : p.year;
    var nextMonth = p.month === 12 ? 1 : p.month + 1;
    var end = Date.parse(nextYear + '-' + (nextMonth < 10 ? '0' : '') + nextMonth + '-01T00:00:00+08:00');
    return { start: start, end: end };
  }
  function rareCard(start, end) {
    var rows = L.rareGoodHabits(state.events, settings, start, end, 5);
    if (!rows.length) return '<div class="card rare-card"><b>最少出現的好習慣 Top 5</b><p class="muted">項目庫裡還沒有加分項目。</p></div>';
    return '<div class="card rare-card"><b>最少出現的好習慣 Top 5</b>' + rows.map(function (r) {
      return '<div class="srow rare-row"><span><b>' + esc(r.name) + '</b><div class="muted">' + esc(r.category) + ' · +' + r.points + '</div></span><b>' + r.count + ' 次</b></div>';
    }).join('') + '</div>';
  }
  function endOfDayScore(ymd) {
    return L.endOfDayScore(state.events, settings, ymd);
  }
  function weekStripHtml(now) {
    var today = L.dayKey(now);
    return '<div class="week-strip" aria-label="本週">' + L.weekDates(now).map(function (ymd) {
      return dayCellHtml(ymd, today, true);
    }).join('') + '</div>';
  }
  function monthCalHtml(now) {
    if (!calOpen) return '<button type="button" class="cal-toggle" data-cal-toggle="1">展開本月日曆</button>';
    var today = L.dayKey(now);
    var key = calMonth || today.slice(0, 7);
    var year = +key.slice(0, 4);
    var month = +key.slice(5, 7);
    var first = key + '-01';
    var firstParts = L.taipeiParts(Date.parse(first + 'T12:00:00+08:00'));
    var lead = firstParts.weekday === 0 ? 6 : firstParts.weekday - 1;
    var cells = '';
    for (var i = 0; i < lead; i++) cells += '<i></i>';
    for (var day = 1; day <= 31; day++) {
      var ymd = key + '-' + (day < 10 ? '0' : '') + day;
      var ms = Date.parse(ymd + 'T12:00:00+08:00');
      if (L.taipeiParts(ms).month !== month) break;
      cells += dayCellHtml(ymd, today, false);
    }
    var weekNo = taipeiWeekNumber(Date.parse(first + 'T12:00:00+08:00'));
    var todayLine = '';
    var tp = L.taipeiParts(now);
    if (tp.year === year && tp.month === month) todayLine = '<div class="muted">今天是本月第 ' + tp.day + ' 天</div>';
    return '<div class="month-wrap"><div class="cal-nav"><button type="button" data-cal-move="-1" aria-label="上個月">‹</button><div><b>' +
      year + '年' + month + '月 · 第' + weekNo + '週</b>' + todayLine + '</div><button type="button" data-cal-move="1" aria-label="下個月">›</button></div>' +
      '<div class="home-cal"><i>一</i><i>二</i><i>三</i><i>四</i><i>五</i><i>六</i><i>日</i>' + cells + '</div>' +
      '<button type="button" class="cal-toggle" data-cal-toggle="1">收合日曆</button></div>';
  }
  function dayCellHtml(ymd, today, withWeekday) {
    var future = ymd > today;
    var p = L.taipeiParts(Date.parse(ymd + 'T12:00:00+08:00'));
    var net = future ? null : L.dayNet(state.events, ymd);
    var score = future ? null : L.endOfDayScore(state.events, settings, ymd);
    var band = score == null ? null : L.bandFor(score, settings);
    var cls = 'day-cell' + (ymd === today ? ' today' : '') + (future ? ' future' : '');
    var style = (!future && band) ? 'background:' + band.bg + ';color:' + band.ink : '';
    var wd = withWeekday ? '<span class="dwd">' + '日一二三四五六'[p.weekday] + '</span>' : '';
    var netHtml = future ? '<span class="dnet"> </span>' : '<span class="dnet">' + signed(net) + '</span>';
    return '<button type="button" class="' + cls + '" data-day="' + ymd + '" style="' + style + '">' + wd + '<span class="dnum">' + p.day + '</span>' + netHtml + '</button>';
  }
  function taipeiWeekNumber(ms) {
    var year = L.taipeiParts(ms).year;
    var firstWeek = L.weekStartMs(Date.parse(year + '-01-01T12:00:00+08:00'));
    var thisWeek = L.weekStartMs(ms);
    var n = Math.round((thisWeek - firstWeek) / (7 * 86400000)) + 1;
    return n < 1 ? 1 : n;
  }
  function shiftMonthKey(key, delta) {
    var y = +key.slice(0, 4);
    var m = +key.slice(5, 7) + delta;
    while (m < 1) { m += 12; y -= 1; }
    while (m > 12) { m -= 12; y += 1; }
    return y + '-' + (m < 10 ? '0' : '') + m;
  }
  function openDay(ymd) {
    var today = L.dayKey(Date.now());
    var future = ymd > today;
    var rows = state.events.filter(function (e) {
      return !e.deleted && (!e.type || e.type === 'score') && L.dayKey(Date.parse(e.ts)) === ymd;
    }).sort(function (a, b) { return Date.parse(a.ts) - Date.parse(b.ts); });
    var net = future ? 0 : L.dayNet(state.events, ymd);
    var score = future ? null : L.endOfDayScore(state.events, settings, ymd);
    var band = score == null ? null : L.bandFor(score, settings);
    var summary = future ? '這天還沒到。' : ('當天 ' + signed(net) + ' · 收在 ' + score + ' 分' + (band ? ' ' + band.emoji + ' ' + esc(band.name) : ''));
    var list = rows.length ? '<div class="card">' + rows.map(entryHtml).join('') + '</div><p class="muted">點一筆可修改（需要家長 PIN）。</p>' : '<p class="muted">' + (future ? '這天還沒到。' : '這天沒有紀錄。') + '</p>';
    modal = { html: '<div class="sheet"><h3>' + esc(fmtDay(ymd)) + '</h3><p>' + summary + '</p>' + list + '<button type="button" class="confirm" data-close="1">關閉</button></div>' };
    render();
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
      return '<div class="srow priv-row"><span class="lib-main">' + esc(p) + '</span><span class="danger-wrap"><button type="button" class="danger-btn" data-priv-del="' + i + '">刪除</button></span></div>';
    }).join('');
    var libs = libLibraryHtml();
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
      field('家長 PIN（4 位）', '<button type="button" class="pin-field" data-open-pin="1">' + (settings.pin ? esc(settings.pin.replace(/./g, '•')) + ' · 修改' : '尚未設定，點這裡設定') + '</button>') +
      '<h3>兩支手機同步</h3>' +
      syncStatusBlock() +
      field('Apps Script 網址', '<input id="setUrl" value="' + esc(settings.syncUrl) + '" placeholder="https://script.google.com/macros/s/.../exec" autocomplete="off">') +
      field('同步密語', '<input id="setToken" value="' + esc(settings.syncToken) + '" autocomplete="off">') +
      '<button type="button" class="confirm" data-sync="1">立即同步</button>' +
      '<div class="cta-row"><button class="cta plus" data-export="json">匯出 JSON</button><button class="cta minus" data-export="csv">匯出 CSV</button></div>' +
      '<label class="confirm" style="display:flex;align-items:center;justify-content:center">匯入 JSON<input id="importFile" type="file" accept="application/json" hidden></label>' +
      versionHtml() + '</div>';
  }
  function saveLibOpen() { localStorage.setItem('scoreboard.libOpen', JSON.stringify(libOpen)); }
  function libRow(i) {
    var it = settings.items[i];
    return '<div class="srow lib-item"><button type="button" class="icon-btn" data-item-move="' + i + '" data-dir="-1" aria-label="上移">↑</button><button type="button" class="icon-btn" data-item-move="' + i + '" data-dir="1" aria-label="下移">↓</button><span class="lib-main">' + esc(it.category) + ' · ' + esc(it.name) + '</span><button type="button" class="pts-btn ' + (it.points < 0 ? 'dn' : 'up') + '" data-edit-pts="' + i + '">' + signed(it.points) + '</button><span class="danger-wrap"><button type="button" class="danger-btn" data-item-del="' + i + '">刪除</button></span></div>';
  }
  function libHead(key, name, count, sub) {
    var open = !!libOpen[key];
    return '<button type="button" class="lib-head' + (sub ? ' sub' : '') + (open ? ' open' : '') + '" data-lib-toggle="' + esc(key) + '"><span class="chev" aria-hidden="true">›</span><span class="lib-name">' + esc(name) + '</span><span class="count">' + count + '</span></button>';
  }
  function libLibraryHtml() {
    var groups = [
      { key: 'plus', name: '加分', rows: {}, order: [] },
      { key: 'minus', name: '減分', rows: {}, order: [] }
    ];
    settings.items.forEach(function (it, i) {
      var g = (+it.points || 0) < 0 ? groups[1] : groups[0];
      var cat = it.category || '其他';
      if (!g.rows[cat]) { g.rows[cat] = []; g.order.push(cat); }
      g.rows[cat].push(i);
    });
    return groups.filter(function (g) { return g.order.length; }).map(function (g) {
      var total = 0;
      g.order.forEach(function (cat) { total += g.rows[cat].length; });
      var body = g.order.map(function (cat) {
        var key = g.key + '|' + cat;
        var items = g.rows[cat].map(libRow).join('');
        return '<div class="lib-sub">' + libHead(key, cat, g.rows[cat].length, true) + '<div class="lib-body"' + (libOpen[key] ? '' : ' hidden') + '>' + items + '</div></div>';
      }).join('');
      return '<div class="lib-sec">' + libHead(g.key, g.name, total, false) + '<div class="lib-body"' + (libOpen[g.key] ? '' : ' hidden') + '>' + body + '</div></div>';
    }).join('');
  }
  function versionCard(row) {
    return '<article class="ver"><div class="ver-h"><b>v' + esc(row.version) + '</b><span>' + esc(row.date) + '</span></div><ul>' +
      (row.notes || []).map(function (note) { return '<li>' + esc(note) + '</li>'; }).join('') + '</ul></article>';
  }
  function versionHtml() {
    var rel = window.ScoreVersion || { current: '', history: [] };
    var history = rel.history || [];
    var latest = history[0];
    var older = history.slice(1).map(versionCard).join('');
    return '<section class="version-log"><h3>版本紀錄</h3><p class="version-now">目前版本 <b>v' + esc(rel.current) + '</b></p>' +
      (latest ? versionCard(latest) : '') +
      (older ? '<button type="button" class="ver-toggle" data-ver-toggle="1">' + (showOldVersions ? '收合舊版本' : '顯示舊版本') + '</button><div class="ver-old"' + (showOldVersions ? '' : ' hidden') + '>' + older + '</div>' : '') +
      '<p class="version-foot">計分板 v' + esc(rel.current) + '</p></section>';
  }
  function pinKeysHtml() {
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
    return '<div class="pin-pad">' + keys.map(function (k) {
      var label = k === 'del' ? '刪除' : k === 'ok' ? '確定' : k;
      return '<button type="button" class="pin-key' + (k === 'ok' ? ' ok' : '') + '" data-pin-key="' + k + '">' + label + '</button>';
    }).join('') + '</div>';
  }
  function pinSheet(title, digits) {
    return '<div class="sheet pin-sheet"><h3>' + esc(title) + '</h3><div class="pin-readout" id="pinReadout">' + esc(digits || ' ') + '</div>' + pinKeysHtml() + '<button type="button" data-close="1">取消</button></div>';
  }
  function paintPin() {
    var el = document.getElementById('pinReadout');
    if (el && modal) el.textContent = modal.pin || '';
  }
  function field(label, inner) { return '<div class="field"><label>' + label + '</label>' + inner + '</div>'; }

  function commitScore(name, points, category, reason, itemId, alsoSave, stay) {
    var ts = nowIso();
    var prepared = L.prepareScore(state.events, settings, points, ts);
    if (!prepared.points && points < 0) { toast(prepared.warning || '今天不能再扣了'); return; }
    if (prepared.warning) toast(prepared.warning);
    else if (stay) toast('已記錄：' + name + ' ' + signed(prepared.points));
    state.events.push({
      id: uuid(), type: 'score', ts: ts, updatedAt: ts, deviceId: deviceId(), recorder: recorder(),
      itemId: itemId || '', itemName: name, category: category || '其他', points: prepared.points, reason: reason || '', note: reason || '', deleted: false
    });
    if (alsoSave && name) {
      settings.items.push({ id: uuid(), category: category || addCat, name: name, points: addSign * Math.abs(+custom.points || points) });
      touchSettings();
    }
    saveLocal();
    pickedId = '';
    custom = { name: '', points: 5, reason: '', save: false };
    if (!stay) screen = 'home';
    render();
    syncNow();
  }
  function todayItemCount(itemId) {
    if (!itemId) return 0;
    var ymd = L.dayKey(Date.now());
    var n = 0;
    state.events.forEach(function (e) {
      if (!e || e.deleted || (e.type && e.type !== 'score')) return;
      if (e.itemId !== itemId) return;
      if (L.dayKey(Date.parse(e.ts)) !== ymd) return;
      n += 1;
    });
    return n;
  }

  document.body.addEventListener('click', function (ev) {
    if (Date.now() - swipeAt < 400 && ev.target.closest('.swipe-front')) return;
    if (!ev.target.closest('.swipe-row')) closeSwipes();
    var t = ev.target.closest('[data-nav],[data-go-add],[data-sign],[data-cat],[data-pick],[data-confirm-add],[data-rec],[data-edit-title],[data-sync],[data-redeem],[data-event],[data-quick],[data-ov],[data-export],[data-add-priv],[data-add-item],[data-item-del],[data-item-move],[data-priv-del],[data-pin-ok],[data-close],[data-do-delete],[data-do-save-edit],[data-day],[data-cal-toggle],[data-cal-move],[data-edit-pts],[data-step],[data-save-pts],[data-confirm-del],[data-swipe-del],[data-ver-toggle],[data-pin-key],[data-open-pin],[data-log-pick],[data-log-check],[data-day-all],[data-log-delete],[data-lib-toggle]');
    if (!t) return;
    if (t.dataset.nav) { screen = t.dataset.nav; render(); return; }
    if (t.dataset.goAdd) { addSign = +t.dataset.goAdd; screen = 'add'; render(); return; }
    if (t.dataset.sign) { addSign = +t.dataset.sign; pickedId = ''; render(); return; }
    if (t.dataset.cat) { addCat = t.dataset.cat; pickedId = ''; render(); return; }
    if (t.dataset.pick) { pickedId = t.dataset.pick; render(); return; }
    if (t.dataset.rec) { localStorage.setItem(REC_KEY, t.dataset.rec); render(); return; }
    if (t.dataset.editTitle) { startTitleEdit(); return; }
    if (t.dataset.sync) { manualSync(); return; }
    if (t.dataset.calToggle) { calOpen = !calOpen; if (calOpen && !calMonth) calMonth = L.dayKey(Date.now()).slice(0, 7); render(); return; }
    if (t.dataset.calMove) { var base = calMonth || L.dayKey(Date.now()).slice(0, 7); calMonth = shiftMonthKey(base, +t.dataset.calMove); calOpen = true; render(); return; }
    if (t.dataset.day) { openDay(t.dataset.day); return; }
    if (t.dataset.redeem) { redeem(); return; }
    if (t.dataset.quick) { quickAdd(t.dataset.quick); return; }
    if (t.dataset.confirmAdd) { confirmAdd(); return; }
    if (t.dataset.event) {
      var openRow = t.closest('.swipe-row');
      if (openRow && openRow.classList.contains('open')) { closeSwipes(); return; }
      askPin(function () { openEvent(t.dataset.event); });
      return;
    }
    if (t.dataset.swipeDel) { startSwipeDelete(t.dataset.swipeDel); return; }
    if (t.dataset.logPick) { logPicking = !logPicking; if (!logPicking) logSelected = {}; render(); return; }
    if (t.dataset.logCheck) { logSelected[t.dataset.logCheck] = !logSelected[t.dataset.logCheck]; render(); return; }
    if (t.dataset.dayAll) { toggleDay(t.dataset.dayAll); return; }
    if (t.dataset.logDelete) { batchDelete(); return; }
    if (t.dataset.ov) { overview = t.dataset.ov; render(); return; }
    if (t.dataset.export) { exportFile(t.dataset.export); return; }
    if (t.dataset.addPriv) { addPriv(); return; }
    if (t.dataset.addItem) { addLibItem(); return; }
    if (t.dataset.itemDel) { confirmRemove('項目', settings.items[+t.dataset.itemDel], +t.dataset.itemDel, 'items'); return; }
    if (t.dataset.itemMove) { moveItem(+t.dataset.itemMove, +t.dataset.dir); return; }
    if (t.dataset.privDel) { confirmRemove('特權', { name: settings.privileges[+t.dataset.privDel] }, +t.dataset.privDel, 'privileges'); return; }
    if (t.dataset.editPts != null) { openPoints(+t.dataset.editPts); return; }
    if (t.dataset.step) { if (stepRepeating) { stepRepeating = false; return; } nudgePoints(+t.dataset.step); return; }
    if (t.dataset.savePts) { savePoints(); return; }
    if (t.dataset.confirmDel) { runConfirmDelete(); return; }
    if (t.dataset.verToggle) { showOldVersions = !showOldVersions; render(); return; }
    if (t.dataset.openPin) { openSetPin(); return; }
    if (t.dataset.libToggle != null) {
      libOpen[t.dataset.libToggle] = !libOpen[t.dataset.libToggle];
      saveLibOpen();
      render();
      return;
    }
    if (t.dataset.pinKey != null) { pressPinKey(t.dataset.pinKey); return; }
    if (t.dataset.close) { modal = null; render(); return; }
    if (t.dataset.pinOk) { submitPin(); return; }
    if (t.dataset.doDelete) { doDelete(); return; }
    if (t.dataset.doSaveEdit) { doSaveEdit(); return; }
  });
  document.body.addEventListener('pointerup', function (ev) {
    stopStepHold();
    if (!ev.target.closest('[data-sync]')) return;
    ev.preventDefault();
    manualSync();
  });
  document.body.addEventListener('pointercancel', stopStepHold);
  var swipe = null;
  var swipeAt = 0;
  function trackSwipe(ev) {
    var row = ev.target.closest('.swipe-row');
    if (!row || ev.target.closest('.swipe-del')) {
      if (!row) closeSwipes();
      return;
    }
    closeSwipes(row);
    swipe = { row: row, x: ev.clientX, y: ev.clientY, dx: 0, locked: '', id: ev.pointerId };
  }
  function moveSwipe(ev) {
    if (!swipe || ev.pointerId !== swipe.id) return;
    var dx = ev.clientX - swipe.x;
    var dy = ev.clientY - swipe.y;
    if (!swipe.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      swipe.locked = Math.abs(dx) > Math.abs(dy) + 4 ? 'h' : 'v';
      if (swipe.locked === 'v') { swipe = null; return; }
    }
    var x = dx > 0 ? 0 : Math.max(dx, -swipe.row.clientWidth);
    swipe.dx = x;
    swipe.row.classList.add('dragging');
    var front = swipe.row.querySelector('.swipe-front');
    if (front) front.style.transform = 'translateX(' + x + 'px)';
  }
  function endSwipe(ev) {
    if (!swipe || (ev && ev.pointerId != null && ev.pointerId !== swipe.id)) return;
    var row = swipe.row;
    var dx = swipe.dx;
    var locked = swipe.locked;
    swipe = null;
    row.classList.remove('dragging');
    var front = row.querySelector('.swipe-front');
    if (locked !== 'h') return;
    swipeAt = Date.now();
    if (dx <= -Math.min(row.clientWidth * 0.55, 220)) {
      if (front) front.style.transform = '';
      startSwipeDelete(row.getAttribute('data-swipe'));
      return;
    }
    if (dx <= -48) {
      if (front) front.style.transform = 'translateX(-84px)';
      row.classList.add('open');
    } else if (front) front.style.transform = '';
    flushDeferredRender();
  }
  document.body.addEventListener('pointerdown', trackSwipe);
  document.body.addEventListener('pointermove', moveSwipe);
  document.body.addEventListener('pointerup', endSwipe);
  document.body.addEventListener('pointercancel', endSwipe);
  document.body.addEventListener('touchmove', function (ev) {
    if (swipe && swipe.locked === 'h') ev.preventDefault();
  }, { passive: false });
  document.body.addEventListener('pointerdown', function (ev) {
    var btn = ev.target.closest('[data-step]');
    if (!btn) return;
    var delta = +btn.dataset.step;
    stopStepHold();
    stepHold = setTimeout(function () {
      stepRepeating = true;
      stepHold = setInterval(function () { nudgePoints(delta); }, 130);
    }, 420);
  });
  document.body.addEventListener('input', function (ev) {
    var t = ev.target;
    if (t.id === 'noteField') { custom.reason = t.value; return; }
    if (t.id !== 'setUrl' && t.id !== 'setToken') return;
    settings[t.id === 'setUrl' ? 'syncUrl' : 'syncToken'] = t.value.trim();
    touchSettings();
    saveLocal();
    armSyncTimer();
  });
  document.body.addEventListener('change', function (ev) {
    var t = ev.target;
    if (t.id === 'setTitle') return setTextSetting('title', t.value);
    if (t.id === 'setChild') return setTextSetting('childName', t.value);
    if (t.id === 'setStart') return setNumSetting('startScore', t.value);
    if (t.id === 'setCap') return setNumSetting('dailyCap', Math.abs(+t.value || 0));
    if (t.id === 'setStars') return setNumSetting('starCost', Math.max(1, +t.value || 8));
    if (t.id === 'setGift') return setTextSetting('giftLabel', t.value);
    if (t.id === 'setPin') return;
    if (t.id === 'setUrl' || t.id === 'setToken') return;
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
      commitScore(it.name, it.points, it.category, custom.reason, it.id, false, true);
      return;
    }
    if (!custom.name) { toast('請選一個項目，或填自訂名稱'); return; }
    commitScore(custom.name, addSign * Math.abs(+custom.points || 0), addCat, custom.reason, '', custom.save, true);
  }
  function readCustom() {
    var n = document.getElementById('cName');
    var note = document.getElementById('noteField');
    if (note) custom.reason = note.value;
    if (!n) return;
    custom.name = n.value;
    custom.points = Math.abs(+(document.getElementById('cPts').value) || 0);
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
    modal = { kind: 'pin', mode: 'check', pin: '', next: next, html: pinSheet('家長 PIN', '') };
    render();
  }
  function openSetPin() {
    if (!settings.pin) {
      modal = { kind: 'pin', mode: 'set', pin: '', html: pinSheet('設定 4 位 PIN', '') };
    } else {
      modal = { kind: 'pin', mode: 'verify-old', pin: '', html: pinSheet('請輸入舊 PIN', '') };
    }
    render();
  }
  function pressPinKey(key) {
    if (!modal || modal.kind !== 'pin') return;
    if (key === 'del') modal.pin = modal.pin.slice(0, -1);
    else if (key === 'ok') { finishPin(); return; }
    else if (modal.pin.length < 4 && /^[0-9]$/.test(key)) modal.pin += key;
    paintPin();
    if (modal.pin.length === 4 && (modal.mode === 'check' || modal.mode === 'verify-old')) finishPin();
  }
  function finishPin() {
    var entered = modal && modal.pin || '';
    if (modal && modal.mode === 'verify-old') {
      if (entered.length !== 4) { toast('請輸入 4 位數字'); return; }
      if (entered !== settings.pin && entered !== L.initialPin) {
        toast('舊 PIN 不對，可改用初始密碼');
        modal.pin = '';
        paintPin();
        return;
      }
      modal.mode = 'set';
      modal.pin = '';
      modal.html = pinSheet('設定新的 PIN', '');
      render();
      return;
    }
    if (modal && modal.mode === 'set') {
      if (entered.length !== 4) { toast('請輸入 4 位數字'); return; }
      settings.pin = entered;
      touchSettings();
      saveLocal();
      modal = null;
      toast('已更新家長 PIN');
      render();
      syncNow();
      return;
    }
    if (entered !== settings.pin) { toast('PIN 不對'); if (modal) { modal.pin = ''; paintPin(); } return; }
    var next = modal && modal.next;
    modal = null;
    if (next) next();
  }
  function submitPin() { finishPin(); }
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
    var cat = document.getElementById('libCat').value;
    settings.items.push({ id: uuid(), category: cat, name: name, points: pts });
    var sign = pts < 0 ? 'minus' : 'plus';
    libOpen[sign] = true;
    libOpen[sign + '|' + cat] = true;
    saveLibOpen();
    touchSettings();
    saveLocal();
    render();
    syncNow();
  }
  var stepHold = null;
  var stepRepeating = false;
  function stopStepHold() {
    if (stepHold) { clearTimeout(stepHold); clearInterval(stepHold); stepHold = null; }
  }
  function openPoints(index) {
    var it = settings.items[index];
    if (!it) return;
    modal = { kind: 'points', index: index, html: pointsSheet(it, it.points) };
    render();
  }
  function pointsSheet(it, points) {
    var kind = points > 0 ? '加分' : points < 0 ? '扣分' : '分數不能是 0';
    return '<div class="sheet"><h3>' + esc(it.name) + '</h3><p id="ptsKind">' + kind + '</p><div class="stepper"><button type="button" class="step-btn" data-step="-5">−5</button><button type="button" class="step-btn" data-step="-1">−</button><input id="ptsInput" inputmode="numeric" value="' + points + '"><button type="button" class="step-btn" data-step="1">＋</button><button type="button" class="step-btn" data-step="5">＋5</button></div><div class="cta-row"><button type="button" class="cta" data-close="1">取消</button><button type="button" class="cta plus" data-save-pts="1">儲存</button></div></div>';
  }
  function nudgePoints(delta) {
    var input = document.getElementById('ptsInput');
    if (!input) return;
    var next = Math.round(+input.value || 0) + delta;
    input.value = String(next);
    var kind = document.getElementById('ptsKind');
    if (kind) kind.textContent = next > 0 ? '加分' : next < 0 ? '扣分' : '分數不能是 0';
  }
  function savePoints() {
    if (!modal || modal.kind !== 'points') return;
    var input = document.getElementById('ptsInput');
    var next = Math.round(+(input && input.value) || 0);
    if (!next) { toast('分數不能是 0'); return; }
    var it = settings.items[modal.index];
    if (!it) return;
    it.points = next;
    modal = null;
    touchSettings();
    saveLocal();
    render();
    syncNow();
  }
  function confirmRemove(kind, item, index, listName) {
    var label = item && item.name ? item.name : '';
    modal = {
      kind: 'delete',
      html: '<div class="sheet"><h3>確定刪除？</h3><p>' + esc(kind + '「' + label + '」會從清單拿掉。') + '</p><div class="cta-row"><button type="button" class="cta" data-close="1">取消</button><button type="button" class="danger-btn" data-confirm-del="1">刪除</button></div></div>',
      run: function () {
        settings[listName].splice(index, 1);
        touchSettings();
        saveLocal();
        render();
        syncNow();
      }
    };
    render();
  }
  function runConfirmDelete() {
    var run = modal && modal.run;
    modal = null;
    if (run) run();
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

  function saveSyncMeta() {
    localStorage.setItem('scoreboard.syncMeta', JSON.stringify({ state: syncState, error: syncError, at: syncAt }));
  }
  function fmtStamp(iso) {
    var ms = Date.parse(iso);
    if (!ms) return '';
    var p = L.taipeiParts(ms);
    return p.month + '月' + p.day + '日 ' + (p.hour < 10 ? '0' : '') + p.hour + ':' + (p.minute < 10 ? '0' : '') + p.minute;
  }
  function syncStatusBlock() {
    var when = syncAt ? '<div class="muted">上次同步 ' + esc(fmtStamp(syncAt)) + '</div>' : '<div class="muted">還沒同步過</div>';
    var err = syncError ? '<div class="sync-err">' + esc(syncError) + '</div>' : '';
    return '<div class="sync-panel" id="syncPanel"><b>' + syncLabel() + '</b>' + when + err + '</div>';
  }
  function paintSyncStatus() {
    var el = document.getElementById('syncPanel');
    if (el) {
      var holder = document.createElement('div');
      holder.innerHTML = syncStatusBlock();
      el.replaceWith(holder.firstChild);
    }
    var pill = document.querySelector('.sync-pill');
    if (pill) {
      pill.className = 'sync-pill' + ((syncState === 'ok' || syncState === 'unset') ? '' : ' warn');
      var dot = pill.querySelector('.sync-dot');
      pill.textContent = '';
      var mark = document.createElement('i');
      mark.className = 'sync-dot';
      pill.appendChild(mark);
      pill.appendChild(document.createTextNode(syncLabel()));
      if (dot) {}
    }
  }
  function readSyncFields() {
    var urlEl = document.getElementById('setUrl');
    var tokenEl = document.getElementById('setToken');
    if (!urlEl && !tokenEl) return;
    if (urlEl) settings.syncUrl = urlEl.value.trim();
    if (tokenEl) settings.syncToken = tokenEl.value.trim();
    touchSettings();
    saveLocal();
  }
  function execUrlProblem(url) {
    if (!url) return '';
    var path = String(url).split('#')[0].split('?')[0];
    if (!/\/exec\/?$/.test(path)) return '網址要用 /exec 結尾，存取權要選「任何人」';
    return '';
  }
  function parseSyncBody(text) {
    var data = null;
    try { data = JSON.parse(text); } catch (e) {}
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('網址要用 /exec 結尾，存取權要選「任何人」');
    }
    if (data.ok === false) throw new Error(data.error || '同步失敗');
    return data;
  }
  function friendlySyncError(err) {
    var msg = (err && err.message) || '';
    if (!navigator.onLine || msg === 'Failed to fetch' || msg === 'Load failed' || msg === 'NetworkError when attempting to fetch resource.') {
      return '網址不對或沒有網路';
    }
    return msg || '網址不對或沒有網路';
  }
  function manualSync() {
    var now = Date.now();
    if (now - lastSyncTap < 700) return;
    lastSyncTap = now;
    syncNow(true);
  }
  var syncGen = 0;
  var syncInFlight = false;
  var syncWantsToast = false;
  var syncTimer = null;
  var syncRenderPending = false;
  function uiBusy() {
    if (modal) return true;
    if (swipe) return true;
    var el = document.activeElement;
    if (!el || el === document.body || el === document.documentElement) return false;
    var tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }
  function flushDeferredRender() {
    if (!syncRenderPending || uiBusy()) return;
    render();
  }
  function showSyncResult(manual) {
    if (manual || !uiBusy()) render();
    else {
      syncRenderPending = true;
      paintSyncStatus();
    }
  }
  function armSyncTimer() {
    if (syncTimer) clearInterval(syncTimer);
    syncTimer = null;
    if (document.visibilityState !== 'visible') return;
    if (!settings.syncUrl || !settings.syncToken) return;
    syncTimer = setInterval(function () {
      if (document.visibilityState !== 'visible' || syncInFlight) return;
      syncNow(false);
    }, 60000);
  }
  function syncNow(manual) {
    if (manual) readSyncFields();
    if (syncInFlight) {
      if (manual) syncWantsToast = true;
      if (manual) toast('同步中…', 4500);
      return;
    }
    var urlWarn = execUrlProblem(settings.syncUrl);
    if (!settings.syncUrl || !settings.syncToken) {
      syncState = 'unset';
      syncError = '';
      saveSyncMeta();
      paintSyncStatus();
      if (manual) toast(urlWarn || '請先在設定貼上同步網址和密語', 4500);
      return;
    }
    if (urlWarn) {
      syncState = 'error';
      syncError = urlWarn;
      saveSyncMeta();
      paintSyncStatus();
      if (manual) toast('同步失敗：' + urlWarn, 4500);
      return;
    }
    syncState = 'syncing';
    syncError = '';
    syncInFlight = true;
    saveSyncMeta();
    paintSyncStatus();
    if (manual) toast('同步中…', 4500);
    var gen = ++syncGen;
    var payload = JSON.stringify({ token: settings.syncToken, events: state.events, settings: settings });
    fetch(settings.syncUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: payload })
      .then(function (r) { return r.text(); })
      .then(function (text) {
        if (gen !== syncGen) return;
        var data = parseSyncBody(text);
        if (data.events) state.events = L.mergeEvents(state.events, data.events);
        if (data.settings) settings = state.settings = L.mergeSettings(settings, data.settings);
        var extra = L.ensureSettlements(state.events, settings, Date.now());
        if (extra.length) state.events = state.events.concat(extra);
        saveLocal();
        syncState = 'ok';
        syncError = '';
        syncAt = nowIso();
        saveSyncMeta();
        var announce = manual || syncWantsToast;
        syncWantsToast = false;
        showSyncResult(announce);
        if (announce) toast('同步成功', 4500);
      })
      .catch(function (err) {
        if (gen !== syncGen) return;
        var msg = friendlySyncError(err);
        syncState = navigator.onLine ? 'error' : 'offline';
        syncError = msg;
        saveSyncMeta();
        var announce = manual || syncWantsToast;
        syncWantsToast = false;
        showSyncResult(announce);
        if (announce) toast('同步失敗：' + msg, 4500);
      })
      .then(function () {
        if (gen === syncGen) syncInFlight = false;
      });
  }
  window.addEventListener('online', function () {
    if (document.visibilityState === 'visible') syncNow(false);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (syncTimer) { clearInterval(syncTimer); syncTimer = null; }
      stopFx();
      return;
    }
    armSyncTimer();
    syncNow(false);
    if (screen === 'home') beginHomeFx();
  });
  document.body.addEventListener('focusout', function () {
    setTimeout(flushDeferredRender, 30);
  });
  window.addEventListener('resize', noteLayout);
  window.addEventListener('orientationchange', noteLayout);
  function noteLayout() {
    var w = window.innerWidth;
    var h = window.innerHeight;
    var mode = (w >= 1080 && w > h) ? 'pad-land' : (w >= 700 && h >= 700) ? 'pad-port' : 'phone';
    document.documentElement.setAttribute('data-layout', mode);
    placeGauges(true);
  }

  function watchUpdates(script, scope) {
    if (!('serviceWorker' in navigator)) return;
    var reloadKey = 'sw-reload:' + scope;
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController) {
        hadController = true;
        return;
      }
      if (sessionStorage.getItem(reloadKey) === '1') {
        sessionStorage.removeItem(reloadKey);
        return;
      }
      sessionStorage.setItem(reloadKey, '1');
      window.location.reload();
    });
    navigator.serviceWorker.register(script, { scope: scope, updateViaCache: 'none' }).then(function (reg) {
      function check() { reg.update().catch(function () {}); }
      check();
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') check();
      });
    }).catch(function () {});
  }

  noteLayout();
  boot();
  armSyncTimer();
  watchUpdates('./sw.js', './');
})();
