/* 航班查詢畫面。條件在手機上篩選靜態班表，搜尋後收成一行。 */
(function () {
  'use strict';
  var L = window.FlightLogic;
  var V = window.FlightVersion;
  var DAY = ['日', '一', '二', '三', '四', '五', '六'];
  var state = {
    dataset: null,
    failed: false,
    searched: false,
    open: true,
    limit: 24,
    origin: '',
    dest: '',
    dateFrom: '',
    dateTo: '',
    depFrom: '',
    depTo: '',
    arrFrom: '',
    arrTo: ''
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function codeish(text) {
    var t = String(text || '').trim();
    return /^[a-zA-Z]{3}$/.test(t) ? t.toUpperCase() : t;
  }

  function placeQuery(text) {
    var q = String(text || '').trim();
    if (!q) return { region: '', airport: '' };
    var lower = q.toLowerCase();
    for (var i = 0; i < L.REGIONS.length; i++) {
      if (L.REGIONS[i].name === q || L.REGIONS[i].id === lower) return { region: L.REGIONS[i].id, airport: '' };
    }
    return { region: '', airport: q };
  }

  function regionName(id) {
    for (var i = 0; i < L.REGIONS.length; i++) if (L.REGIONS[i].id === id) return L.REGIONS[i].name;
    return id;
  }

  function selectedAirlines() {
    var on = Array.prototype.map.call(document.querySelectorAll('#airlines .chip.on'), function (b) { return b.getAttribute('data-al'); });
    if (!on.length || on.length === L.AIRLINES.length) return [];
    return on;
  }

  function airlineText() {
    var ids = selectedAirlines();
    if (!ids.length) return '全部航空';
    return ids.map(function (id) { return L.airlineName(id); }).join('、');
  }

  function timeText() {
    var dep = state.depFrom || state.depTo;
    var arr = state.arrFrom || state.arrTo;
    if (!dep && !arr) return '任何時間';
    var parts = [];
    if (dep) parts.push('起飛 ' + (state.depFrom || '00:00') + '–' + (state.depTo || '23:59'));
    if (arr) parts.push('抵達 ' + (state.arrFrom || '00:00') + '–' + (state.arrTo || '23:59'));
    return parts.join(' ');
  }

  function dateText() {
    if (!state.dateFrom && !state.dateTo) return '未來 3 個月';
    return (state.dateFrom || '今天') + '–' + (state.dateTo || '3 個月後');
  }

  function summaryLine() {
    var dest = placeQuery(state.dest);
    var to = dest.region ? regionName(dest.region) : (codeish(state.dest) || '任何目的地');
    return (codeish(state.origin) || '任何出發地') + ' → ' + to + ' · ' + airlineText() + ' · ' + timeText();
  }

  function readForm() {
    state.origin = document.getElementById('origin').value;
    state.dest = document.getElementById('dest').value;
    state.dateFrom = document.getElementById('dateFrom').value;
    state.dateTo = document.getElementById('dateTo').value;
    state.depFrom = document.getElementById('depFrom').value;
    state.depTo = document.getElementById('depTo').value;
    state.arrFrom = document.getElementById('arrFrom').value;
    state.arrTo = document.getElementById('arrTo').value;
    document.getElementById('airSum').textContent = '航空公司 · ' + airlineText();
    document.getElementById('timeSum').textContent = '出發 / 抵達時間 · ' + timeText();
    document.getElementById('dateSum').textContent = '日期 · ' + dateText();
  }

  function query() {
    var dest = placeQuery(state.dest);
    return {
      today: L.taipeiToday(),
      airlines: selectedAirlines(),
      originQuery: state.origin,
      destQuery: dest.airport,
      region: dest.region,
      dateFrom: state.dateFrom,
      dateTo: state.dateTo,
      depFrom: state.depFrom,
      depTo: state.depTo,
      arrFrom: state.arrFrom,
      arrTo: state.arrTo
    };
  }

  function setOpen(open) {
    state.open = open;
    document.getElementById('filters').hidden = !open;
    var bar = document.getElementById('summaryBar');
    bar.hidden = open || !state.searched;
    if (!bar.hidden) bar.textContent = summaryLine();
  }

  function clock(hhmm, plus) {
    if (!hhmm) return '—';
    return hhmm + (plus ? '+1' : '');
  }

  function daysHtml(days) {
    var set = {};
    (days || []).forEach(function (d) { set[d] = true; });
    return '<div class="days" aria-label="飛行日">' + DAY.map(function (name, i) {
      return '<i class="' + (set[i] ? 'on' : '') + '">' + name + '</i>';
    }).join('') + '</div>';
  }

  function city(code) {
    return L.airport(code, state.dataset && state.dataset.airports).zh;
  }

  function paintMeta() {
    var data = state.dataset;
    var meta = document.getElementById('meta');
    var banner = document.getElementById('banner');
    var win = L.windowBounds(L.taipeiToday());
    if (!data || state.failed || (!data.flights.length && !data.sample)) {
      meta.textContent = '尚未載入航班資料';
      banner.hidden = true;
      return;
    }
    var parts = ['查詢 ' + win.start + ' 到 ' + win.end];
    if (data.sample) parts.unshift('這是示範資料');
    else if (data.generatedAt) parts.unshift('更新於 ' + data.generatedAt.replace('T', ' ').slice(0, 16) + ' UTC');
    if (data.coverageEnd) parts.push('班表收到 ' + data.coverageEnd);
    meta.textContent = parts.join(' · ');
    banner.hidden = !data.sample;
    if (data.sample) banner.textContent = '示範資料：下面不是真實航班，只供試用畫面。';
  }

  function emptyHtml() {
    if (state.failed || !state.dataset || (!state.dataset.flights.length && !state.dataset.sample)) {
      return '<div class="empty"><p>尚未載入航班資料</p><p class="sub">金鑰設定好並跑完更新後，重新打開這一頁就會出現班表。也可以先看示範資料。</p><button type="button" id="sample">示範資料</button></div>';
    }
    if (!state.searched) {
      return '<div class="empty"><p>找接下來 3 個月的班表</p><p class="sub">填出發地或目的地，再按搜尋。</p></div>';
    }
    return '<div class="empty"><p>這個條件沒有航班</p><p class="sub">試著放寬日期、時段或區域。</p></div>';
  }

  function paint() {
    paintMeta();
    readForm();
    setOpen(state.open);
    var box = document.getElementById('results');
    var count = document.getElementById('count');
    var data = state.dataset;
    if (!data || !data.flights.length || !state.searched) {
      count.textContent = '';
      box.innerHTML = emptyHtml();
      var sample = document.getElementById('sample');
      if (sample) sample.addEventListener('click', loadSample);
      return;
    }
    var found = L.filterSchedules(data, query());
    var routes = L.groupRoutes(found.flights, found.from, found.to);
    var rows = 0;
    routes.forEach(function (route) { rows += route.rows.length; });
    count.textContent = routes.length + ' 條航線，' + rows + ' 個班表';
    if (!routes.length) {
      box.innerHTML = emptyHtml();
      return;
    }
    var html = '';
    var used = 0;
    var more = false;
    for (var r = 0; r < routes.length; r++) {
      if (used >= state.limit) { more = true; break; }
      var route = routes[r];
      html += '<section class="route"><h2>' + esc(route.orig) + ' <span>→</span> ' + esc(route.dest) + '</h2>';
      html += '<p class="cities">' + esc(city(route.orig)) + ' → ' + esc(city(route.dest)) + '</p>';
      route.rows.forEach(function (row) {
        html += '<article class="flight"><div class="line"><b>' + esc(row.no) + '</b><span>' +
          esc(clock(row.dep, row.depPlus)) + '–' + esc(clock(row.arr, row.arrPlus)) + '</span></div>';
        html += daysHtml(row.days);
        if (row.showDates) html += '<p class="range">' + esc(L.shortRange(row.start, row.end)) + '</p>';
        html += '</article>';
      });
      html += '</section>';
      used++;
    }
    if (more) html += '<button type="button" id="more" class="more">顯示更多</button>';
    box.innerHTML = html;
    var moreBtn = document.getElementById('more');
    if (moreBtn) moreBtn.addEventListener('click', function () {
      state.limit += 24;
      paint();
    });
  }

  function loadJson(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (res) {
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    });
  }

  function loadSample() {
    loadJson('data/sample.json').then(function (data) {
      state.dataset = data;
      state.failed = false;
      paint();
    }).catch(function () {
      state.failed = true;
      paint();
    });
  }

  function boot() {
    document.getElementById('ver').textContent = '版本 ' + V.current + ' · ' + V.history[0].date;
    document.getElementById('notes').innerHTML = V.history.map(function (rel) {
      return '<p><b>' + esc(rel.version) + '</b> ' + esc(rel.date) + '</p><ul>' +
        rel.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>';
    }).join('');
    document.getElementById('airlines').innerHTML = L.AIRLINES.map(function (a) {
      return '<button type="button" class="chip on" data-al="' + a.id + '" aria-pressed="true">' + esc(a.name) + '</button>';
    }).join('');
    document.getElementById('filters').addEventListener('submit', function (ev) {
      ev.preventDefault();
      state.searched = true;
      state.open = false;
      state.limit = 24;
      paint();
    });
    document.getElementById('summaryBar').addEventListener('click', function () {
      state.open = true;
      paint();
    });
    document.getElementById('airlines').addEventListener('click', function (ev) {
      var chip = ev.target.closest('.chip');
      if (!chip) return;
      chip.classList.toggle('on');
      chip.setAttribute('aria-pressed', chip.classList.contains('on') ? 'true' : 'false');
      readForm();
    });
    document.getElementById('airAll').addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('#airlines .chip'), function (chip) {
        chip.classList.add('on');
        chip.setAttribute('aria-pressed', 'true');
      });
      readForm();
    });
    document.getElementById('filters').addEventListener('input', readForm);
    loadJson('data/schedule.json').then(function (data) {
      state.dataset = data;
      paint();
    }).catch(function () {
      state.failed = true;
      state.dataset = null;
      paint();
    });
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
    }
  }

  boot();
})();
