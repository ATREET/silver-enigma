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
    offline: false,
    routeOpen: {},
    flightOpen: {},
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

  var picked = { origin: null, dest: null };

  function comboQuery(which) {
    var input = document.getElementById(which);
    var text = input ? input.value.trim() : '';
    var choice = picked[which];
    if (choice && text === choice.label) return choice.iata;
    return text;
  }

  function summaryLine() {
    var from = codeish(comboQuery('origin')) || '任何出發地';
    var dest = codeish(comboQuery('dest'));
    var to = dest || (state.region ? regionName(state.region) : '') || '任何目的地';
    var line = from + ' → ' + to + ' · ' + airlineText() + ' · ' + L.shortRange(state.dateFrom, state.dateTo);
    if (timeText() !== '任何時間') line += ' · ' + timeText();
    return line;
  }

  function readForm() {
    state.origin = comboQuery('origin');
    state.dest = comboQuery('dest');
    state.region = document.getElementById('region').value;
    state.dateFrom = document.getElementById('dateFrom').value;
    state.dateTo = document.getElementById('dateTo').value;
    state.depFrom = document.getElementById('depFrom').value;
    state.depTo = document.getElementById('depTo').value;
    state.arrFrom = document.getElementById('arrFrom').value;
    state.arrTo = document.getElementById('arrTo').value;
    document.getElementById('airSum').textContent = '航空公司 · ' + airlineText();
    document.getElementById('timeSum').textContent = '出發 / 抵達時間 · ' + timeText();
  }

  function query() {
    return {
      today: L.taipeiToday(),
      airlines: selectedAirlines(),
      originQuery: state.origin,
      destQuery: state.dest,
      region: state.region,
      dateFrom: state.dateFrom,
      dateTo: state.dateTo,
      depFrom: state.depFrom,
      depTo: state.depTo,
      arrFrom: state.arrFrom,
      arrTo: state.arrTo
    };
  }

  function portsFor(which) {
    if (!state.dataset) return [];
    if (which === 'origin') return L.departureAirports(state.dataset);
    readForm();
    return L.destinationChoices(state.dataset, {
      today: L.taipeiToday(),
      origin: state.origin,
      region: document.getElementById('region').value,
      airlines: selectedAirlines(),
      dateFrom: state.dateFrom,
      dateTo: state.dateTo
    });
  }

  function portLabel(ap) { return ap.zh + ' ' + ap.iata; }

  function renderCombo(which) {
    var input = document.getElementById(which);
    var text = input.value.trim();
    var choice = picked[which];
    var filter = choice && text === choice.label ? '' : text;
    var ports = portsFor(which).filter(function (ap) { return L.airportMatchesFilter(ap, filter); });
    var html = '';
    var regionId = which === 'dest' ? document.getElementById('region').value : '';
    if (regionId) html += '<li class="combo-head">' + esc(regionName(regionId)) + ' · ' + ports.length + ' 個機場</li>';
    html += '<li><button type="button" data-iata="">不限</button></li>';
    ports.forEach(function (ap) {
      var count = ap.count != null ? '<span class="n">' + ap.count + ' 班</span>' : '';
      html += '<li><button type="button" class="combo-row" data-iata="' + esc(ap.iata) + '"><span>' + esc(portLabel(ap)) + '</span>' + count + '</button></li>';
    });
    if (!ports.length) html += '<li class="empty-opt">沒有符合的機場</li>';
    var list = document.getElementById(which + 'List');
    list.innerHTML = html;
    document.getElementById(which + 'Clear').hidden = !text;
  }

  function viewportBox() {
    var vv = window.visualViewport;
    var top = vv ? vv.offsetTop : 0;
    var height = vv ? vv.height : window.innerHeight;
    return { top: top, bottom: top + height, height: height };
  }

  function ensureRoom(which) {
    var input = document.getElementById(which);
    var rect = input.getBoundingClientRect();
    var view = viewportBox();
    if (view.bottom - rect.bottom >= 180) return;
    var desiredTop = view.top + 16;
    var delta = rect.top - desiredTop;
    if (delta > 8) window.scrollBy(0, delta);
  }

  function placeList(which) {
    var input = document.getElementById(which);
    var rect = input.getBoundingClientRect();
    var list = document.getElementById(which + 'List');
    var view = viewportBox();
    var left = Math.round(rect.left);
    var width = Math.round(rect.width);
    if (left < 8) left = 8;
    if (left + width > window.innerWidth - 8) width = Math.max(160, window.innerWidth - left - 8);
    var availBelow = view.bottom - rect.bottom;
    var availAbove = rect.top - view.top;
    var cap = window.innerHeight * 0.55;
    list.style.left = left + 'px';
    list.style.width = width + 'px';
    list.style.bottom = 'auto';
    var openAbove = availBelow < 148 && availAbove > availBelow + 48;
    if (!openAbove) {
      var belowMax = Math.max(140, Math.min(availBelow - 12, cap));
      if (availBelow - 12 < belowMax) belowMax = Math.max(96, availBelow - 12);
      list.style.maxHeight = Math.round(belowMax) + 'px';
      list.style.top = Math.round(rect.bottom + 6) + 'px';
    } else {
      var aboveMax = Math.max(140, Math.min(availAbove - 12, cap));
      if (availAbove - 12 < aboveMax) aboveMax = Math.max(96, availAbove - 12);
      list.style.maxHeight = Math.round(aboveMax) + 'px';
      list.style.top = '0px';
      var height = list.getBoundingClientRect().height;
      var top = Math.round(rect.top - 6 - height);
      if (top < view.top + 4) top = Math.round(view.top + 4);
      list.style.top = top + 'px';
    }
    var placed = list.getBoundingClientRect();
    rect = input.getBoundingClientRect();
    if (!openAbove && placed.top < rect.bottom + 4) {
      list.style.top = Math.round(parseFloat(list.style.top) + (rect.bottom + 6 - placed.top)) + 'px';
    } else if (openAbove && placed.bottom > rect.top - 4) {
      list.style.top = Math.round(parseFloat(list.style.top) - (placed.bottom - (rect.top - 6))) + 'px';
    }
  }

  function closeCombo(which) {
    var list = document.getElementById(which + 'List');
    if (!list) return;
    list.hidden = true;
    document.getElementById(which).setAttribute('aria-expanded', 'false');
  }

  function openCombo(which) {
    closeCombo(which === 'origin' ? 'dest' : 'origin');
    renderCombo(which);
    var list = document.getElementById(which + 'List');
    list.hidden = false;
    list.scrollTop = 0;
    ensureRoom(which);
    placeList(which);
    document.getElementById(which).setAttribute('aria-expanded', 'true');
  }

  function chooseCombo(which, iata) {
    var input = document.getElementById(which);
    if (!iata) {
      picked[which] = null;
      input.value = '';
    } else {
      var ap = L.airport(iata, state.dataset && state.dataset.airports);
      picked[which] = { iata: ap.iata, label: portLabel(ap) };
      input.value = picked[which].label;
    }
    closeCombo(which);
    document.getElementById(which + 'Clear').hidden = !input.value;
    readForm();
  }

  function fillRegions() {
    var el = document.getElementById('region');
    var current = el.value;
    var regions = state.dataset ? L.searchRegions(state.dataset) : L.SEARCH_REGIONS;
    el.innerHTML = '<option value="">不限區域</option>' + regions.map(function (r) {
      return '<option value="' + esc(r.id) + '">' + esc(r.name) + '</option>';
    }).join('');
    if (current && el.querySelector('option[value="' + current + '"]')) el.value = current;
  }

  function applyDates(force) {
    var lim = L.searchLimit(L.taipeiToday(), state.dataset && state.dataset.coverageEnd);
    var from = document.getElementById('dateFrom');
    var to = document.getElementById('dateTo');
    from.min = to.min = lim.min;
    from.max = to.max = lim.max;
    if (force || !from.value) from.value = lim.from;
    if (force || !to.value) to.value = lim.to;
    if (from.value < lim.min) from.value = lim.min;
    if (to.value > lim.max) to.value = lim.max;
    if (from.value > to.value) to.value = from.value;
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

  function daysHtml(days, compact) {
    var set = {};
    (days || []).forEach(function (d) { set[d] = true; });
    return '<div class="days' + (compact ? ' compact' : '') + '" aria-label="飛行日">' + DAY.map(function (name, i) {
      return '<i class="' + (set[i] ? 'on' : '') + '">' + name + '</i>';
    }).join('') + '</div>';
  }

  function airlineId(no) {
    var id = String(no || '').slice(0, 2).toUpperCase();
    for (var i = 0; i < L.AIRLINES.length; i++) if (L.AIRLINES[i].id === id) return id;
    return '';
  }

  function flightGroups(rows) {
    var map = {};
    var order = [];
    (rows || []).forEach(function (row) {
      if (!map[row.no]) {
        map[row.no] = [];
        order.push(row.no);
      }
      map[row.no].push(row);
    });
    order.sort(function (a, b) {
      var ad = map[a][0].dep;
      var bd = map[b][0].dep;
      if (ad !== bd) return ad < bd ? -1 : 1;
      return a.localeCompare(b, 'en', { numeric: true });
    });
    return order.map(function (no) {
      var patterns = map[no].slice().sort(function (a, b) {
        if (a.dep !== b.dep) return a.dep < b.dep ? -1 : 1;
        return a.start < b.start ? -1 : 1;
      });
      var union = {};
      patterns.forEach(function (row) { (row.days || []).forEach(function (d) { union[d] = true; }); });
      return {
        no: no,
        al: airlineId(no),
        patterns: patterns,
        union: Object.keys(union).map(function (d) { return +d; }),
        summary: patterns[0]
      };
    });
  }

  function city(code) {
    return L.airport(code, state.dataset && state.dataset.airports).zh;
  }

  function paintMeta() {
    var data = state.dataset;
    var meta = document.getElementById('meta');
    var banner = document.getElementById('banner');
    var stale = document.getElementById('stale');
    var offline = document.getElementById('offlineNote');
    var win = L.windowBounds(L.taipeiToday());
    if (!data || state.failed || (!data.flights.length && !data.sample)) {
      meta.textContent = '尚未載入航班資料';
      banner.hidden = true;
      stale.hidden = true;
      offline.hidden = true;
      return;
    }
    var fresh = L.scheduleFreshness(data.generatedAt, new Date(), !!data.sample);
    var parts = ['查詢 ' + win.start + ' 到 ' + win.end];
    if (data.sample) parts.unshift('這是示範資料');
    else if (fresh.updated) parts.unshift('更新於 ' + fresh.updated + ' 台灣時間');
    if (data.coverageEnd) parts.push('班表收到 ' + data.coverageEnd);
    meta.textContent = parts.join(' · ');
    banner.hidden = !data.sample;
    if (data.sample) banner.textContent = '示範資料：下面不是真實航班，只供試用畫面。';
    if (fresh.stale) {
      stale.hidden = false;
      stale.textContent = fresh.missing
        ? '⚠️ 班表沒有更新時間，資料可能不是最新。'
        : '⚠️ 班表已超過 ' + fresh.days + ' 天未更新（最後更新 ' + fresh.updated + ' 台灣時間），資料可能不是最新。';
    } else stale.hidden = true;
    offline.hidden = !state.offline;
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
      document.getElementById('tools').hidden = true;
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
    document.getElementById('tools').hidden = !routes.length;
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
      var routeKey = route.orig + '>' + route.dest;
      var groups = flightGroups(route.rows);
      var routeOn = state.routeOpen[routeKey] === true;
      html += '<section class="route' + (routeOn ? ' open' : '') + '">';
      html += '<button type="button" class="route-head" data-route="' + esc(routeKey) + '" aria-expanded="' + (routeOn ? 'true' : 'false') + '">';
      html += '<h2>' + esc(route.orig) + ' <span>→</span> ' + esc(route.dest) + '</h2>';
      html += '<span class="route-meta">' + esc(city(route.orig)) + ' → ' + esc(city(route.dest)) + ' · ' + groups.length + ' 班</span></button><div class="route-body">';
      groups.forEach(function (group) {
        var al = group.al ? ' al-' + group.al : '';
        if (group.patterns.length < 2) {
          var only = group.patterns[0];
          html += '<article class="flight flat' + al + '"><div class="flight-head">';
          html += '<div class="line"><b>' + esc(group.no) + '</b><span class="when">' + esc(clock(only.dep, only.depPlus)) + '–' + esc(clock(only.arr, only.arrPlus)) + '</span></div>';
          html += daysHtml(only.days, false);
          if (!L.coversRange(only, found.from, found.to)) html += '<p class="range">' + esc(L.shortRange(only.start, only.end)) + '</p>';
          html += '</div></article>';
          return;
        }
        var flightKey = routeKey + '|' + group.no;
        var flightOn = !!state.flightOpen[flightKey];
        var sameTime = group.patterns.every(function (row) {
          return row.dep === group.summary.dep && row.arr === group.summary.arr && row.arrPlus === group.summary.arrPlus && row.depPlus === group.summary.depPlus;
        });
        html += '<article class="flight' + al + (flightOn ? ' open' : '') + '">';
        html += '<button type="button" class="flight-head" data-flight="' + esc(flightKey) + '" aria-expanded="' + (flightOn ? 'true' : 'false') + '">';
        html += '<div class="line"><b>' + esc(group.no) + '</b>';
        if (sameTime) html += '<span class="when">' + esc(clock(group.summary.dep, group.summary.depPlus)) + '–' + esc(clock(group.summary.arr, group.summary.arrPlus)) + '</span>';
        html += '<span class="kinds">' + group.patterns.length + ' 種班期 ' + (flightOn ? '▾' : '▸') + '</span></div>';
        html += daysHtml(group.union, true);
        html += '</button><div class="patterns">';
        group.patterns.forEach(function (row) {
          html += '<div class="pattern"><span class="when">' + esc(clock(row.dep, row.depPlus)) + '–' + esc(clock(row.arr, row.arrPlus)) + '</span>';
          html += '<p class="range">' + esc(L.shortRange(row.start, row.end)) + '</p>';
          html += daysHtml(row.days, false) + '</div>';
        });
        html += '</div></article>';
      });
      html += '</div></section>';
      used++;
    }
    if (more) html += '<button type="button" id="more" class="more">顯示更多</button>';
    box.innerHTML = html;
  }

  function loadSchedule() {
    state.offline = false;
    return fetch('data/schedule.json', { cache: 'no-store' }).then(function (res) {
      if (res.headers.get('X-Flights-Offline') === '1') state.offline = true;
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    }).catch(function () {
      if (!window.caches) throw new Error('offline');
      return caches.match('data/schedule.json').then(function (cached) {
        if (!cached) throw new Error('offline');
        state.offline = true;
        return cached.json();
      });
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

  function setAll(open) {
    var buttons = document.querySelectorAll('[data-route]');
    Array.prototype.forEach.call(buttons, function (btn) {
      var routeKey = btn.getAttribute('data-route');
      state.routeOpen[routeKey] = open;
      var body = btn.parentNode.querySelectorAll('[data-flight]');
      Array.prototype.forEach.call(body, function (flight) {
        state.flightOpen[flight.getAttribute('data-flight')] = open;
      });
    });
    paint();
  }

  function bindCombo(which) {
    var input = document.getElementById(which);
    input.addEventListener('focus', function () {
      openCombo(which);
    });
    input.addEventListener('input', function () {
      if (picked[which] && input.value.trim() !== picked[which].label) picked[which] = null;
      openCombo(which);
    });
    input.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter') return;
      var list = document.getElementById(which + 'List');
      if (list.hidden) return;
      var first = list.querySelector('button[data-iata]:not([data-iata=""])');
      if (!first) return;
      ev.preventDefault();
      chooseCombo(which, first.getAttribute('data-iata'));
    });
    document.getElementById(which + 'Clear').addEventListener('click', function () {
      chooseCombo(which, '');
      input.focus();
    });
    var list = document.getElementById(which + 'List');
    document.body.appendChild(list);
    var drag = { x: 0, y: 0, moved: false };
    function drifted(x, y) {
      return Math.abs(y - drag.y) > 8 || Math.abs(x - drag.x) > 8;
    }
    list.addEventListener('pointerdown', function (ev) {
      drag.x = ev.clientX;
      drag.y = ev.clientY;
      drag.moved = false;
    }, { passive: true });
    list.addEventListener('pointermove', function (ev) {
      if (drifted(ev.clientX, ev.clientY)) drag.moved = true;
    }, { passive: true });
    list.addEventListener('touchmove', function (ev) {
      var t = ev.changedTouches && ev.changedTouches[0];
      if (t && drifted(t.clientX, t.clientY)) drag.moved = true;
    }, { passive: true });
    function pick(ev) {
      var point = ev.changedTouches && ev.changedTouches[0];
      var x = point ? point.clientX : ev.clientX;
      var y = point ? point.clientY : ev.clientY;
      if (drag.moved || drifted(x, y)) return;
      var btn = ev.target.closest('button[data-iata]');
      if (!btn) return;
      chooseCombo(which, btn.getAttribute('data-iata'));
    }
    list.addEventListener('pointerup', pick);
    list.addEventListener('click', pick);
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

  function boot() {
    document.getElementById('ver').textContent = '版本 ' + V.current + ' · ' + V.history[0].date;
    document.getElementById('notes').innerHTML = V.history.map(function (rel) {
      return '<p><b>' + esc(rel.version) + '</b> ' + esc(rel.date) + '</p><ul>' +
        rel.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>';
    }).join('');
    document.getElementById('airlines').innerHTML = L.AIRLINES.map(function (a) {
      var on = a.id === 'BR';
      return '<button type="button" class="chip al-' + a.id + (on ? ' on' : '') + '" data-al="' + a.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(a.name) + '</button>';
    }).join('');
    applyDates(true);
    fillRegions();
    bindCombo('origin');
    bindCombo('dest');
    document.getElementById('filters').addEventListener('submit', function (ev) {
      ev.preventDefault();
      state.searched = true;
      state.open = false;
      state.limit = 24;
      state.routeOpen = {};
      state.flightOpen = {};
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
    document.getElementById('region').addEventListener('change', function () {
      var choice = picked.dest;
      if (choice && !portsFor('dest').some(function (ap) { return ap.iata === choice.iata; })) chooseCombo('dest', '');
      if (!document.getElementById('destList').hidden) renderCombo('dest');
      readForm();
    });
    document.getElementById('filters').addEventListener('input', readForm);
    document.addEventListener('pointerdown', function (ev) {
      if (ev.target.closest('.combo') || ev.target.closest('.combo-list')) return;
      closeCombo('origin');
      closeCombo('dest');
    });
    function openWhich() {
      if (!document.getElementById('originList').hidden) return 'origin';
      if (!document.getElementById('destList').hidden) return 'dest';
      return '';
    }
    function followList(ev) {
      if (ev && ev.target && ev.target.classList && ev.target.classList.contains('combo-list')) return;
      var which = openWhich();
      if (which) placeList(which);
    }
    function followKeyboard() {
      var which = openWhich();
      if (!which) return;
      ensureRoom(which);
      placeList(which);
    }
    window.addEventListener('resize', followKeyboard);
    window.addEventListener('scroll', followList, true);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', followKeyboard);
      window.visualViewport.addEventListener('scroll', followList);
    }
    document.getElementById('expandAll').addEventListener('click', function () { setAll(true); });
    document.getElementById('collapseAll').addEventListener('click', function () { setAll(false); });
    document.getElementById('results').addEventListener('click', function (ev) {
      if (ev.target.closest('#more')) {
        state.limit += 24;
        paint();
        return;
      }
      var flightBtn = ev.target.closest('[data-flight]');
      if (flightBtn) {
        var flightKey = flightBtn.getAttribute('data-flight');
        state.flightOpen[flightKey] = !state.flightOpen[flightKey];
        paint();
        return;
      }
      var routeBtn = ev.target.closest('[data-route]');
      if (routeBtn) {
        var routeKey = routeBtn.getAttribute('data-route');
        state.routeOpen[routeKey] = !state.routeOpen[routeKey];
        paint();
      }
    });
    loadSchedule().then(function (data) {
      state.dataset = data;
      fillRegions();
      applyDates(false);
      paint();
    }).catch(function () {
      state.failed = true;
      state.dataset = null;
      paint();
    });
    watchUpdates('./sw.js', './');
  }

  boot();
})();
