/* 航班查詢畫面。篩選都在這支手機上跑，資料是靜態 JSON。 */
(function () {
  'use strict';
  var L = window.FlightLogic;
  var V = window.FlightVersion;
  var state = {
    dataset: null,
    failed: false,
    months: 3,
    airlines: [],
    region: '',
    airportQuery: '',
    taiwanDepart: '',
    dateFrom: '',
    dateTo: '',
    depFrom: '',
    depTo: '',
    arrFrom: '',
    arrTo: '',
    sort: 'time',
    view: 'schedule',
    limit: 40
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function clockLabel(hhmm, plus) {
    if (!hhmm) return '—';
    return hhmm + (plus ? '+1' : '');
  }

  function place(code) {
    var ap = L.airport(code, state.dataset && state.dataset.airports);
    return esc(ap.iata) + ' ' + esc(ap.zh);
  }

  function fillSelect(el, rows, placeholder) {
    var html = '<option value="">' + placeholder + '</option>';
    rows.forEach(function (row) {
      html += '<option value="' + esc(row.id || row.iata) + '">' + esc(row.name || (row.zh + ' ' + row.iata)) + '</option>';
    });
    el.innerHTML = html;
  }

  function chipHtml() {
    return L.AIRLINES.map(function (a) {
      return '<button type="button" class="chip on" data-al="' + a.id + '" aria-pressed="true">' + esc(a.name) + ' ' + a.id + '</button>';
    }).join('');
  }

  function selectedAirlines() {
    var on = Array.prototype.map.call(document.querySelectorAll('#airlines .chip.on'), function (b) { return b.getAttribute('data-al'); });
    if (!on.length || on.length === L.AIRLINES.length) return [];
    return on;
  }

  function readForm() {
    state.airlines = selectedAirlines();
    state.region = document.getElementById('region').value;
    state.airportQuery = document.getElementById('airport').value;
    state.taiwanDepart = document.getElementById('tw').value;
    state.dateFrom = document.getElementById('dateFrom').value;
    state.dateTo = document.getElementById('dateTo').value;
    state.depFrom = document.getElementById('depFrom').value;
    state.depTo = document.getElementById('depTo').value;
    state.arrFrom = document.getElementById('arrFrom').value;
    state.arrTo = document.getElementById('arrTo').value;
    state.sort = document.getElementById('sort').value;
    state.view = document.getElementById('view').value;
  }

  function query() {
    return {
      today: L.taipeiToday(),
      months: state.months,
      airlines: state.airlines,
      region: state.region,
      airportQuery: state.airportQuery,
      taiwanDepart: state.taiwanDepart,
      dateFrom: state.dateFrom,
      dateTo: state.dateTo,
      depFrom: state.depFrom,
      depTo: state.depTo,
      arrFrom: state.arrFrom,
      arrTo: state.arrTo
    };
  }

  function card(flight, date) {
    var bits = [];
    if (flight.aircraft) bits.push('機型 ' + esc(flight.aircraft));
    if (flight.codeshare && flight.codeshare.length) bits.push('共用班號 ' + esc(flight.codeshare.join('、')));
    if (flight.terminal) bits.push('航廈 ' + esc(flight.terminal));
    var when = date ? '<p class="when">' + esc(L.formatDate(date)) + '</p>' : '';
    return '<article class="card al-' + esc(flight.al) + '">' +
      '<header><b>' + esc(flight.no) + '</b><span>' + esc(L.airlineName(flight.al)) + '</span></header>' +
      when +
      '<p class="route">' + place(flight.orig) + ' → ' + place(flight.dest) + '</p>' +
      '<p class="time">' + esc(clockLabel(flight.dep, flight.depPlus)) + ' → ' + esc(clockLabel(flight.arr, flight.arrPlus)) + '</p>' +
      '<p class="meta">' + esc(L.dayLabel(flight.days)) + ' · ' + esc(flight.start) + ' 到 ' + esc(flight.end) + '</p>' +
      (bits.length ? '<p class="meta">' + bits.join(' · ') + '</p>' : '') +
      '</article>';
  }

  function paintMeta() {
    var data = state.dataset;
    var meta = document.getElementById('meta');
    var banner = document.getElementById('banner');
    if (!data || state.failed) {
      meta.textContent = '尚未載入航班資料';
      banner.hidden = true;
      return;
    }
    if (!data.flights.length && !data.sample) {
      meta.textContent = '尚未載入航班資料';
      banner.hidden = true;
      return;
    }
    var parts = [];
    if (data.sample) parts.push('這是示範資料');
    else if (data.generatedAt) parts.push('更新於 ' + data.generatedAt.replace('T', ' ').slice(0, 16) + ' UTC');
    var win = L.windowBounds(L.taipeiToday(), state.months);
    parts.push('查詢 ' + win.start + ' 到 ' + win.end);
    if (data.coverageEnd) {
      parts.push('班表收到 ' + data.coverageEnd);
      if (data.coverageEnd < win.end) parts.push('超過這天沒有資料，定期班表通常只到這一季結束');
    }
    meta.textContent = parts.join(' · ');
    if (data.sample) {
      banner.hidden = false;
      banner.textContent = '示範資料：下面不是真實航班，只供試用畫面。';
    } else banner.hidden = true;
  }

  function emptyHtml() {
    if (state.failed || !state.dataset || (!state.dataset.flights.length && !state.dataset.sample)) {
      return '<div class="empty"><p>尚未載入航班資料</p><p class="sub">金鑰設定好並跑完更新後，重新打開這一頁就會出現班表。也可以先看示範資料。</p><button type="button" id="sample">示範資料</button></div>';
    }
    return '<div class="empty"><p>這個條件沒有航班</p><p class="sub">試著放寬日期、時段或區域。</p></div>';
  }

  function paint() {
    paintMeta();
    var box = document.getElementById('results');
    var summary = document.getElementById('summary');
    var data = state.dataset;
    if (!data || !data.flights.length) {
      summary.textContent = '';
      box.innerHTML = emptyHtml();
      var btn = document.getElementById('sample');
      if (btn) btn.addEventListener('click', loadSample);
      return;
    }
    var found = L.filterSchedules(data, query());
    var flights = L.sortFlights(found.flights, state.sort);
    summary.textContent = flights.length + ' 個班表，區間內 ' + found.departures + ' 班';
    if (!flights.length) {
      box.innerHTML = emptyHtml();
      return;
    }
    var html = '';
    var more = false;
    if (state.view === 'date') {
      var grouped = L.groupDepartures(flights, found.from, found.to, state.limit);
      grouped.groups.forEach(function (group) {
        html += '<h2>' + esc(L.formatDate(group.date)) + '</h2>';
        group.flights.forEach(function (flight) { html += card(flight, group.date); });
      });
      more = grouped.truncated;
    } else {
      flights.slice(0, state.limit).forEach(function (flight) { html += card(flight); });
      more = flights.length > state.limit;
    }
    if (more) html += '<button type="button" id="more" class="more">顯示更多</button>';
    box.innerHTML = html;
    var moreBtn = document.getElementById('more');
    if (moreBtn) moreBtn.addEventListener('click', function () {
      state.limit += 60;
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
      state.limit = 40;
      paint();
    }).catch(function () {
      state.failed = true;
      paint();
    });
  }

  function boot() {
    document.getElementById('ver').textContent = '版本 ' + V.current + ' · ' + V.history[0].date;
    var notes = document.getElementById('notes');
    notes.innerHTML = V.history.map(function (rel) {
      return '<p><b>' + esc(rel.version) + '</b> ' + esc(rel.date) + '</p><ul>' +
        rel.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>';
    }).join('');
    document.getElementById('airlines').innerHTML = chipHtml();
    fillSelect(document.getElementById('region'), L.REGIONS, '不限區域');
    fillSelect(document.getElementById('tw'), L.taiwanAirports().map(function (ap) {
      return { iata: ap.iata, name: ap.zh + ' ' + ap.iata };
    }), '不限出發地');
    document.getElementById('months').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-m]');
      if (!btn) return;
      state.months = +btn.getAttribute('data-m');
      state.limit = 40;
      Array.prototype.forEach.call(document.querySelectorAll('#months button'), function (b) {
        b.classList.toggle('on', b === btn);
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      paint();
    });
    document.getElementById('airlines').addEventListener('click', function (ev) {
      var chip = ev.target.closest('.chip');
      if (!chip) return;
      chip.classList.toggle('on');
      chip.setAttribute('aria-pressed', chip.classList.contains('on') ? 'true' : 'false');
      state.limit = 40;
      readForm();
      paint();
    });
    document.getElementById('airAll').addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('#airlines .chip'), function (chip) {
        chip.classList.add('on');
        chip.setAttribute('aria-pressed', 'true');
      });
      state.limit = 40;
      readForm();
      paint();
    });
    document.getElementById('filters').addEventListener('input', function () {
      state.limit = 40;
      readForm();
      paint();
    });
    document.getElementById('filters').addEventListener('change', function () {
      state.limit = 40;
      readForm();
      paint();
    });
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
