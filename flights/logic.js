/* 航班班表：把 TDX 定期時刻表收成可篩選的班表，並在今天起 3 個月內展開飛行日。瀏覽器與 Node 共用。 */
(function (root) {
  'use strict';

  var AIRLINES = [
    { id: 'CI', name: '中華航空' },
    { id: 'BR', name: '長榮航空' },
    { id: 'JX', name: '星宇航空' },
    { id: 'IT', name: '台灣虎航' },
    { id: 'AE', name: '華信航空' },
    { id: 'B7', name: '立榮航空' }
  ];
  var AIRLINE_IDS = AIRLINES.map(function (a) { return a.id; });

  var REGIONS = [
    { id: 'nea', name: '東北亞' },
    { id: 'jp', name: '日本' },
    { id: 'kr', name: '韓國' },
    { id: 'hkmo', name: '港澳' },
    { id: 'cn', name: '中國大陸' },
    { id: 'sea', name: '東南亞' },
    { id: 'sa', name: '南亞' },
    { id: 'me', name: '中東' },
    { id: 'same', name: '南亞/中東' },
    { id: 'eu', name: '歐洲' },
    { id: 'na', name: '北美' },
    { id: 'oc', name: '大洋洲' },
    { id: 'tw', name: '國內' }
  ];
  var SEARCH_REGIONS = [
    { id: 'jp', name: '日本' },
    { id: 'kr', name: '韓國' },
    { id: 'hkmo', name: '港澳' },
    { id: 'cn', name: '中國大陸' },
    { id: 'sea', name: '東南亞' },
    { id: 'same', name: '南亞/中東' },
    { id: 'eu', name: '歐洲' },
    { id: 'na', name: '北美' },
    { id: 'oc', name: '大洋洲' },
    { id: 'tw', name: '國內' }
  ];
  var TW_FIRST = ['TPE', 'TSA', 'KHH', 'RMQ', 'TNN', 'HUN', 'TTT', 'KNH', 'MZG'];

  var DAY_KEYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var DAY_ZH = ['日', '一', '二', '三', '四', '五', '六'];

  function catalog() {
    if (root.FlightAirports) return root.FlightAirports;
    if (typeof require === 'function') {
      try { return require('./airports.js'); } catch (e) { return null; }
    }
    return null;
  }

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function dateStr(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }

  function parts(ymd) {
    var p = String(ymd || '').split('-');
    return { y: +p[0], m: +p[1], d: +p[2] };
  }

  function taipeiToday(now) {
    var fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'
    });
    return fmt.format(now || new Date());
  }

  function taipeiPart(date, type) {
    var fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Taipei',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    });
    var parts = fmt.formatToParts(date);
    for (var i = 0; i < parts.length; i++) if (parts[i].type === type) return parts[i].value;
    return '';
  }

  function taipeiDateTime(value) {
    var date = value instanceof Date ? value : new Date(value);
    if (!value || isNaN(date.getTime())) return '';
    var hour = taipeiPart(date, 'hour');
    if (hour === '24') hour = '00';
    return taipeiPart(date, 'year') + '-' + taipeiPart(date, 'month') + '-' + taipeiPart(date, 'day') + ' ' + hour + ':' + taipeiPart(date, 'minute');
  }

  function scheduleFreshness(generatedAt, now, sample) {
    var nowDate = now instanceof Date ? now : new Date(now || Date.now());
    if (sample) return { stale: false, days: 0, updated: generatedAt ? taipeiDateTime(generatedAt) : '', missing: false };
    if (!generatedAt) return { stale: true, days: null, updated: '', missing: true };
    var then = new Date(generatedAt);
    if (isNaN(then.getTime())) return { stale: true, days: null, updated: '', missing: true };
    var age = nowDate.getTime() - then.getTime();
    return {
      stale: age > 48 * 60 * 60 * 1000,
      days: Math.floor(age / (24 * 60 * 60 * 1000)),
      updated: taipeiDateTime(then),
      missing: false
    };
  }

  function addDays(ymd, n) {
    var p = parts(ymd);
    var dt = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
    return dt.toISOString().slice(0, 10);
  }

  function addMonths(ymd, n) {
    var p = parts(ymd);
    var index = p.m - 1 + n;
    var year = p.y + Math.floor(index / 12);
    var month = ((index % 12) + 12) % 12;
    var last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return dateStr(year, month + 1, Math.min(p.d, last));
  }

  function weekday(ymd) {
    var p = parts(ymd);
    return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
  }

  function windowBounds(today) {
    return { start: today, end: addMonths(today, 3) };
  }

  function ymd(value) {
    var m = String(value || '').match(/\d{4}-\d{2}-\d{2}/);
    return m ? m[0] : '';
  }

  function clockMinutes(value) {
    if (value == null || value === '') return null;
    var m = String(value).match(/(\d{1,2}):(\d{2})/);
    if (!m) return null;
    return (+m[1]) * 60 + (+m[2]);
  }

  function clockText(value) {
    var m = String(value || '').match(/(\d{1,2}):(\d{2})/);
    if (!m) return '';
    return pad(+m[1]) + ':' + m[2];
  }

  function hasPlus(value) { return /\+1/.test(String(value || '')); }

  function cargoKeys(airline, number) {
    var al = String(airline || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    var num = String(number || '').toUpperCase().replace(/\s/g, '');
    if (al && num.indexOf(al) === 0) num = num.slice(al.length);
    if (!al && /^[A-Z]{2}/.test(num)) {
      al = num.slice(0, 2);
      num = num.slice(2);
    }
    var digits = num.replace(/^0+/, '') || '0';
    var keys = {};
    [al + num, al + digits, al + padDigits(digits, 3), al + padDigits(digits, 4)].forEach(function (k) {
      if (k && al) keys[k] = true;
    });
    return Object.keys(keys);
  }

  function padDigits(digits, width) {
    var s = String(digits);
    while (s.length < width) s = '0' + s;
    return s;
  }

  function asSet(value) {
    if (!value) return null;
    if (typeof value.has === 'function') return value;
    var set = new Set();
    var list = Array.isArray(value) ? value : [];
    list.forEach(function (item) { cargoKeys('', item).forEach(function (k) { set.add(k); }); });
    return set;
  }

  function isCargoNumber(fn, cargo) {
    var set = asSet(cargo);
    if (!set) return false;
    var keys = cargoKeys('', fn);
    for (var i = 0; i < keys.length; i++) if (set.has(keys[i])) return true;
    return false;
  }

  function rememberCargo(set, airline, number) {
    cargoKeys(airline, number).forEach(function (k) { set.add(k); });
  }

  function airportId(value) {
    if (!value) return '';
    if (typeof value === 'string') return value.toUpperCase();
    return String(value.AirportID || value.AirportIATA || '').toUpperCase();
  }

  function normalizeRow(row, options) {
    var al = String(row.AirlineID || '').toUpperCase();
    if (AIRLINE_IDS.indexOf(al) === -1) return null;
    if (row.IsCargo === 1 || row.IsCargo === true) return null;
    var no = String(row.FlightNumber || '').toUpperCase().replace(/\s/g, '');
    if (!no) return null;
    if (no.indexOf(al) !== 0) no = al + no;
    if (isCargoNumber(no, options && options.cargo)) return null;
    var orig = airportId(row.DepartureAirportID || row.DepartureAirport);
    var dest = airportId(row.ArrivalAirportID || row.ArrivalAirport);
    if (!orig || !dest) return null;
    var start = ymd(row.ScheduleStartDate || row.FlightDate);
    var end = ymd(row.ScheduleEndDate || row.FlightDate);
    if (!start || !end || start > end) return null;
    var days = [];
    if (row.ScheduleStartDate || row.Monday != null || row.Sunday != null) {
      DAY_KEYS.forEach(function (key, index) { if (row[key]) days.push(index); });
    } else if (start) {
      days.push(weekday(start));
    }
    if (!days.length) return null;
    var today = options && options.today;
    var horizon = options && options.horizon;
    if (today && end < today) return null;
    if (horizon && start > horizon) return null;
    var share = [];
    var rawShare = row.CodeShare || row.CodeShares || [];
    if (!Array.isArray(rawShare)) rawShare = [];
    rawShare.forEach(function (cs) {
      if (!cs) return;
      if (typeof cs === 'string') { share.push(cs.toUpperCase()); return; }
      var id = String(cs.AirlineID || '').toUpperCase();
      var num = String(cs.FlightNumber || '').toUpperCase();
      var text = id && num.indexOf(id) !== 0 ? id + num : (num || id);
      if (text) share.push(text);
    });
    var ac = row.AircraftType || row.AcType || '';
    if (!ac && options && options.aircraft) ac = aircraftFor(options.aircraft, no, orig, dest);
    return {
      al: al,
      no: no,
      orig: orig,
      dest: dest,
      dep: clockText(row.DepartureTime),
      arr: clockText(row.ArrivalTime),
      depPlus: hasPlus(row.DepartureTime) ? 1 : 0,
      arrPlus: hasPlus(row.ArrivalTime) ? 1 : 0,
      days: days,
      start: start,
      end: end,
      aircraft: ac ? String(ac) : '',
      codeshare: share,
      terminal: row.Terminal ? String(row.Terminal) : ''
    };
  }

  function aircraftFor(map, no, orig, dest) {
    var keys = cargoKeys('', no);
    for (var i = 0; i < keys.length; i++) {
      var hit = map[keys[i] + '|' + orig + '|' + dest];
      if (hit) return hit;
    }
    return '';
  }

  function normalizeSchedules(rows, options) {
    var opts = options || {};
    var out = [];
    var seen = {};
    (rows || []).forEach(function (row) {
      var flight = normalizeRow(row, opts);
      if (!flight) return;
      var key = [flight.no, flight.orig, flight.dest, flight.dep, flight.start, flight.end, flight.days.join('')].join('|');
      if (seen[key]) return;
      seen[key] = true;
      out.push(flight);
    });
    out.sort(function (a, b) {
      return a.no < b.no ? -1 : a.no > b.no ? 1 : (a.dep < b.dep ? -1 : a.dep > b.dep ? 1 : 0);
    });
    return out;
  }

  function collectSupplements(rows) {
    var cargo = new Set();
    var aircraft = {};
    (rows || []).forEach(function (row) {
      var orig = airportId(row.DepartureAirportID || row.DepartureAirport);
      var dest = airportId(row.ArrivalAirportID || row.ArrivalAirport);
      var al = String(row.AirlineID || '').toUpperCase();
      var no = String(row.FlightNumber || '');
      if (row.IsCargo === 1 || row.IsCargo === true) {
        rememberCargo(cargo, al, no);
        return;
      }
      var ac = row.AircraftType || row.AcType || '';
      if (!ac || !orig || !dest) return;
      cargoKeys(al, no).forEach(function (k) { aircraft[k + '|' + orig + '|' + dest] = String(ac); });
    });
    return { cargo: cargo, aircraft: aircraft };
  }

  function coverageOf(flights) {
    var start = null;
    var end = null;
    (flights || []).forEach(function (f) {
      if (!start || f.start < start) start = f.start;
      if (!end || f.end > end) end = f.end;
    });
    return { coverageStart: start, coverageEnd: end };
  }

  function buildDataset(input) {
    var flights = input.flights || [];
    var span = coverageOf(flights);
    return {
      generatedAt: input.generatedAt || null,
      source: input.source || 'TDX',
      sample: !!input.sample,
      coverageStart: span.coverageStart,
      coverageEnd: span.coverageEnd,
      cargoExcluded: input.cargoExcluded || 0,
      airports: input.airports || {},
      flights: flights
    };
  }

  function airport(code, extras) {
    var c = String(code || '').toUpperCase();
    var cat = catalog();
    var base = cat && cat.byCode ? cat.byCode[c] : null;
    var extra = extras && extras[c];
    return {
      iata: c,
      zh: (base && base.zh) || (extra && extra.zh) || c,
      en: (base && base.en) || (extra && extra.en) || c,
      region: (base && base.region) || (extra && extra.region) || ''
    };
  }

  function inRegion(ap, regionId) {
    if (!ap || !regionId) return false;
    if (regionId === 'nea') return ap.region === 'jp' || ap.region === 'kr' || ap.region === 'nea';
    if (regionId === 'same') return ap.region === 'sa' || ap.region === 'me' || ap.region === 'same';
    return ap.region === regionId;
  }

  function byZh(a, b) { return a.zh.localeCompare(b.zh, 'zh-Hant'); }

  function presentAirports(dataset) {
    var extras = dataset && dataset.airports;
    var seen = {};
    (dataset && dataset.flights || []).forEach(function (flight) {
      seen[flight.orig] = true;
      seen[flight.dest] = true;
    });
    return Object.keys(seen).map(function (code) { return airport(code, extras); });
  }

  function searchRegions(dataset) {
    var ports = presentAirports(dataset);
    return SEARCH_REGIONS.filter(function (region) {
      return ports.some(function (ap) { return inRegion(ap, region.id); });
    });
  }

  function airportsForRegion(dataset, regionId) {
    return presentAirports(dataset).filter(function (ap) {
      return !regionId || inRegion(ap, regionId);
    }).sort(byZh);
  }

  function flightOriginMatches(flight, origin, extras) {
    var q = String(origin || '').trim();
    if (!q) return true;
    if (/^[A-Za-z]{3}$/.test(q)) return flight.orig === q.toUpperCase();
    return airportMatchesQuery(airport(flight.orig, extras), q);
  }

  function destinationChoices(dataset, query) {
    var q = query || {};
    var extras = dataset && dataset.airports;
    var range = effectiveRange(q);
    var airlines = q.airlines || [];
    var counts = {};
    (dataset && dataset.flights || []).forEach(function (flight) {
      if (airlines.length && airlines.indexOf(flight.al) === -1) return;
      if (!flightOriginMatches(flight, q.origin, extras)) return;
      var destAp = airport(flight.dest, extras);
      if (q.region && !inRegion(destAp, q.region)) return;
      var n = operatingDates(flight, range.from, range.to).length;
      if (!n) return;
      if (!counts[flight.dest]) counts[flight.dest] = { ap: destAp, count: 0 };
      counts[flight.dest].count += n;
    });
    var airports = Object.keys(counts).map(function (code) {
      var row = counts[code];
      return { iata: row.ap.iata, zh: row.ap.zh, en: row.ap.en, region: row.ap.region, count: row.count };
    });
    airports.sort(function (a, b) {
      if (a.count !== b.count) return b.count - a.count;
      return a.iata < b.iata ? -1 : a.iata > b.iata ? 1 : 0;
    });
    return airports;
  }

  function departureAirports(dataset) {
    var ports = presentAirports(dataset);
    var rank = {};
    TW_FIRST.forEach(function (code, i) { rank[code] = i; });
    return ports.slice().sort(function (a, b) {
      var at = a.region === 'tw' ? 0 : 1;
      var bt = b.region === 'tw' ? 0 : 1;
      if (at !== bt) return at - bt;
      var ar = rank[a.iata];
      var br = rank[b.iata];
      if (ar != null || br != null) return (ar == null ? 99 : ar) - (br == null ? 99 : br);
      return byZh(a, b);
    });
  }

  function searchLimit(today, coverageEnd) {
    var win = windowBounds(today);
    var max = win.end;
    if (coverageEnd && coverageEnd < max) max = coverageEnd;
    var month = addMonths(today, 1);
    if (month > max) month = max;
    return { min: today, max: max, from: today, to: month };
  }

  function matchesRegion(flight, regionId, extras) {
    if (!regionId) return true;
    var a = airport(flight.orig, extras);
    var b = airport(flight.dest, extras);
    if (regionId === 'tw') return a.region === 'tw' && b.region === 'tw';
    var foreign = [a, b].filter(function (ap) { return ap.region && ap.region !== 'tw'; });
    var pool = foreign.length ? foreign : [a, b];
    return pool.some(function (ap) { return inRegion(ap, regionId); });
  }

  function airportMatchesQuery(ap, query) {
    var q = String(query || '').trim().toLowerCase();
    if (!q) return false;
    if (ap.iata.toLowerCase() === q) return true;
    if (ap.zh.toLowerCase().indexOf(q) !== -1) return true;
    if (ap.en.toLowerCase().indexOf(q) !== -1) return true;
    return false;
  }

  function airportMatchesFilter(ap, query) {
    var q = String(query || '').trim().toLowerCase();
    if (!q) return true;
    return ap.iata.toLowerCase().indexOf(q) !== -1 ||
      ap.zh.toLowerCase().indexOf(q) !== -1 ||
      ap.en.toLowerCase().indexOf(q) !== -1;
  }

  function matchesAirportQuery(flight, query, extras) {
    if (!query || !String(query).trim()) return true;
    return airportMatchesQuery(airport(flight.orig, extras), query) ||
      airportMatchesQuery(airport(flight.dest, extras), query);
  }

  function matchesEndpoint(flight, query, extras, end) {
    if (!query || !String(query).trim()) return true;
    var code = end === 'dest' ? flight.dest : flight.orig;
    return airportMatchesQuery(airport(code, extras), query);
  }

  function operatesOn(flight, ymdValue) {
    if (ymdValue < flight.start || ymdValue > flight.end) return false;
    return flight.days.indexOf(weekday(ymdValue)) !== -1;
  }

  function operatingDates(flight, from, to) {
    var dates = [];
    var start = from > flight.start ? from : flight.start;
    var end = to < flight.end ? to : flight.end;
    var d = start;
    var guard = 0;
    while (d <= end && guard < 400) {
      if (flight.days.indexOf(weekday(d)) !== -1) dates.push(d);
      d = addDays(d, 1);
      guard++;
    }
    return dates;
  }

  function anyDate(flight, from, to) {
    if (!from || !to || from > to) return false;
    var start = from > flight.start ? from : flight.start;
    var end = to < flight.end ? to : flight.end;
    var d = start;
    var guard = 0;
    while (d <= end && guard < 7) {
      if (flight.days.indexOf(weekday(d)) !== -1) return true;
      d = addDays(d, 1);
      guard++;
    }
    return false;
  }

  function inSpan(minutes, from, to) {
    if (from == null && to == null) return true;
    if (minutes == null) return false;
    if (from == null) return minutes <= to;
    if (to == null) return minutes >= from;
    if (from <= to) return minutes >= from && minutes <= to;
    return minutes >= from || minutes <= to;
  }

  function effectiveRange(query) {
    var today = query.today || taipeiToday();
    var win = windowBounds(today);
    var from = win.start;
    var to = win.end;
    if (query.dateFrom && query.dateFrom > from) from = query.dateFrom;
    if (query.dateTo && query.dateTo < to) to = query.dateTo;
    return { from: from, to: to, windowStart: win.start, windowEnd: win.end };
  }

  function filterSchedules(dataset, query) {
    var q = query || {};
    var extras = dataset && dataset.airports;
    var range = effectiveRange(q);
    var airlines = q.airlines || [];
    var depFrom = clockMinutes(q.depFrom);
    var depTo = clockMinutes(q.depTo);
    var arrFrom = clockMinutes(q.arrFrom);
    var arrTo = clockMinutes(q.arrTo);
    var flights = [];
    if (!range.from || range.from > range.to) {
      return { flights: flights, from: range.from, to: range.to, departures: 0, windowStart: range.windowStart, windowEnd: range.windowEnd };
    }
    (dataset && dataset.flights || []).forEach(function (flight) {
      if (airlines.length && airlines.indexOf(flight.al) === -1) return;
      if (q.taiwanDepart && flight.orig !== q.taiwanDepart) return;
      if (!matchesRegion(flight, q.region, extras)) return;
      if (!matchesAirportQuery(flight, q.airportQuery, extras)) return;
      if (!matchesEndpoint(flight, q.originQuery, extras, 'orig')) return;
      if (!matchesEndpoint(flight, q.destQuery, extras, 'dest')) return;
      if (!inSpan(clockMinutes(flight.dep), depFrom, depTo)) return;
      if (!inSpan(clockMinutes(flight.arr), arrFrom, arrTo)) return;
      if (!anyDate(flight, range.from, range.to)) return;
      flights.push(flight);
    });
    var departures = 0;
    flights.forEach(function (flight) { departures += operatingDates(flight, range.from, range.to).length; });
    return {
      flights: flights,
      from: range.from,
      to: range.to,
      departures: departures,
      windowStart: range.windowStart,
      windowEnd: range.windowEnd
    };
  }

  function sortFlights(list, mode) {
    var out = (list || []).slice();
    out.sort(function (a, b) {
      if (mode === 'number') {
        var byNo = a.no.localeCompare(b.no, 'en', { numeric: true });
        if (byNo) return byNo;
        return a.dep < b.dep ? -1 : a.dep > b.dep ? 1 : 0;
      }
      if (a.dep !== b.dep) return a.dep < b.dep ? -1 : 1;
      return a.no.localeCompare(b.no, 'en', { numeric: true });
    });
    return out;
  }

  function groupDepartures(flights, from, to, limit) {
    var groups = [];
    var total = 0;
    var shown = 0;
    var cap = limit == null ? 80 : limit;
    var d = from;
    var guard = 0;
    while (d && to && d <= to && guard < 400) {
      var items = [];
      (flights || []).forEach(function (flight) { if (operatesOn(flight, d)) items.push(flight); });
      if (items.length) {
        total += items.length;
        if (shown < cap) {
          var slice = items.slice(0, cap - shown);
          groups.push({ date: d, flights: slice, hidden: items.length - slice.length });
          shown += slice.length;
        }
      }
      d = addDays(d, 1);
      guard++;
    }
    return { total: total, groups: groups, truncated: total > shown };
  }

  function coversRange(row, from, to) {
    if (!row || !from || !to) return true;
    return row.start <= from && row.end >= to;
  }

  function shortRange(start, end) {
    function md(ymdValue) {
      var p = parts(ymdValue);
      return p.m + '/' + p.d;
    }
    if (!start || !end) return '';
    return md(start) + '–' + md(end);
  }

  function groupRoutes(flights, from, to) {
    var routes = {};
    (flights || []).forEach(function (flight) {
      var key = flight.orig + '>' + flight.dest;
      if (!routes[key]) routes[key] = { orig: flight.orig, dest: flight.dest, byNo: {} };
      var start = flight.start;
      var end = flight.end;
      if (from && start < from) start = from;
      if (to && end > to) end = to;
      if (start > end) return;
      var pattern = [flight.dep, flight.arr, flight.arrPlus || 0, (flight.days || []).slice().sort().join(',')].join('|');
      var bucket = routes[key].byNo[flight.no] || (routes[key].byNo[flight.no] = {});
      if (!bucket[pattern]) {
        bucket[pattern] = {
          no: flight.no,
          dep: flight.dep,
          arr: flight.arr,
          depPlus: flight.depPlus || 0,
          arrPlus: flight.arrPlus || 0,
          days: (flight.days || []).slice(),
          start: start,
          end: end
        };
      } else {
        if (start < bucket[pattern].start) bucket[pattern].start = start;
        if (end > bucket[pattern].end) bucket[pattern].end = end;
      }
    });
    return Object.keys(routes).sort().map(function (key) {
      var route = routes[key];
      var rows = [];
      Object.keys(route.byNo).forEach(function (no) {
        var patterns = Object.keys(route.byNo[no]).map(function (pattern) { return route.byNo[no][pattern]; });
        var multi = patterns.length > 1;
        patterns.forEach(function (row) { row.showDates = multi; rows.push(row); });
      });
      rows.sort(function (a, b) {
        if (a.dep !== b.dep) return a.dep < b.dep ? -1 : 1;
        var byNo = a.no.localeCompare(b.no, 'en', { numeric: true });
        if (byNo) return byNo;
        return a.start < b.start ? -1 : 1;
      });
      return { orig: route.orig, dest: route.dest, rows: rows };
    });
  }

  function dayLabel(days) {
    var set = {};
    (days || []).forEach(function (d) { set[d] = true; });
    var every = [0, 1, 2, 3, 4, 5, 6].every(function (d) { return set[d]; });
    if (every) return '每天';
    var weekdays = [1, 2, 3, 4, 5].every(function (d) { return set[d]; }) && !set[0] && !set[6];
    if (weekdays) return '週一至週五';
    if (set[0] && set[6] && ![1, 2, 3, 4, 5].some(function (d) { return set[d]; })) return '週六日';
    return '週' + [1, 2, 3, 4, 5, 6, 0].filter(function (d) { return set[d]; }).map(function (d) { return DAY_ZH[d]; }).join('');
  }

  function formatDate(ymdValue) {
    var p = parts(ymdValue);
    return p.m + '月' + p.d + '日 週' + DAY_ZH[weekday(ymdValue)];
  }

  function airlineName(id) {
    for (var i = 0; i < AIRLINES.length; i++) if (AIRLINES[i].id === id) return AIRLINES[i].name;
    return id;
  }

  function taiwanAirports() {
    var cat = catalog();
    if (!cat) return [];
    return cat.list.filter(function (ap) { return ap.region === 'tw'; });
  }

  var api = {
    AIRLINES: AIRLINES,
    REGIONS: REGIONS,
    SEARCH_REGIONS: SEARCH_REGIONS,
    presentAirports: presentAirports,
    searchRegions: searchRegions,
    airportsForRegion: airportsForRegion,
    destinationChoices: destinationChoices,
    departureAirports: departureAirports,
    searchLimit: searchLimit,
    taipeiToday: taipeiToday,
    taipeiDateTime: taipeiDateTime,
    scheduleFreshness: scheduleFreshness,
    addDays: addDays,
    addMonths: addMonths,
    weekday: weekday,
    windowBounds: windowBounds,
    clockMinutes: clockMinutes,
    cargoKeys: cargoKeys,
    isCargoNumber: isCargoNumber,
    rememberCargo: rememberCargo,
    normalizeSchedules: normalizeSchedules,
    collectSupplements: collectSupplements,
    buildDataset: buildDataset,
    coverageOf: coverageOf,
    airport: airport,
    airportMatchesFilter: airportMatchesFilter,
    matchesRegion: matchesRegion,
    operatesOn: operatesOn,
    operatingDates: operatingDates,
    filterSchedules: filterSchedules,
    sortFlights: sortFlights,
    groupDepartures: groupDepartures,
    groupRoutes: groupRoutes,
    shortRange: shortRange,
    coversRange: coversRange,
    dayLabel: dayLabel,
    formatDate: formatDate,
    airlineName: airlineName,
    taiwanAirports: taiwanAirports,
    regionForNationality: function (text) {
      var cat = catalog();
      return cat ? cat.regionForNationality(text) : '';
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlightLogic = api;
})(typeof self !== 'undefined' ? self : this);
