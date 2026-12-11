const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../flights/logic.js');
const V = require('../flights/version.js');
const fetchScript = require('../flights/scripts/fetch.js');

const TODAY = '2026-12-10';

function raw(over) {
  return Object.assign({
    AirlineID: 'CI',
    FlightNumber: 'CI100',
    DepartureAirportID: 'TPE',
    ArrivalAirportID: 'NRT',
    DepartureTime: '08:10',
    ArrivalTime: '12:05',
    ScheduleStartDate: '2026-10-25T00:00:00+08:00',
    ScheduleEndDate: '2027-03-27T00:00:00+08:00',
    Monday: true, Tuesday: true, Wednesday: true, Thursday: true, Friday: true, Saturday: true, Sunday: true,
    CodeShare: [],
    Terminal: '2'
  }, over);
}

test('version is 1.10 on 2026-12-12', function () {
  assert.equal(V.current, '1.10');
  assert.equal(V.history[0].date, '2026-12-12');
  assert.equal(V.history[0].version, '1.10');
  assert.equal(V.history[1].version, '1.9');
  assert.ok(V.history[0].notes.join('').indexOf('App 圖示') !== -1);
});

test('destination list keeps only airports flown from the origin, busiest first', function () {
  var daily = [0, 1, 2, 3, 4, 5, 6];
  var flights = [
    { al: 'BR', orig: 'TPE', dest: 'NRT', dep: '08:00', arr: '12:00', days: daily, start: '2026-12-01', end: '2027-01-31' },
    { al: 'BR', orig: 'TPE', dest: 'CTS', dep: '08:00', arr: '12:00', days: [1], start: '2026-12-01', end: '2027-01-31' },
    { al: 'CI', orig: 'TPE', dest: 'HND', dep: '09:00', arr: '13:00', days: daily, start: '2026-12-01', end: '2027-01-31' },
    { al: 'BR', orig: 'KHH', dest: 'FUK', dep: '08:00', arr: '12:00', days: daily, start: '2026-12-01', end: '2027-01-31' }
  ];
  var list = L.destinationChoices({ airports: {}, flights: flights }, {
    today: '2026-12-10', origin: 'TPE', region: 'jp', airlines: ['BR'],
    dateFrom: '2026-12-10', dateTo: '2027-01-10'
  });
  assert.deepEqual(list.map(function (a) { return a.iata; }), ['NRT', 'CTS']);
  assert.ok(list[0].count > list[1].count);
});

test('a timetable older than 48 hours is stale, in Taiwan time', function () {
  var now = new Date('2026-12-10T12:00:00Z');
  var recent = L.scheduleFreshness('2026-12-10T10:00:00Z', now, false);
  assert.equal(recent.stale, false);
  assert.equal(recent.updated, '2026-12-10 18:00');
  var exact = L.scheduleFreshness('2026-12-08T12:00:00Z', now, false);
  assert.equal(exact.stale, false);
  var old = L.scheduleFreshness('2026-12-08T11:00:00Z', now, false);
  assert.equal(old.stale, true);
  assert.equal(old.days, 2);
  assert.equal(old.updated, '2026-12-08 19:00');
  var missing = L.scheduleFreshness(null, now, false);
  assert.equal(missing.stale, true);
  assert.equal(missing.missing, true);
  var sample = L.scheduleFreshness(null, now, true);
  assert.equal(sample.stale, false);
});

test('rate limit waits use Retry-After, otherwise 15 then 30 then 60 seconds', function () {
  assert.equal(fetchScript.retryDelayMs(0, '2'), 2000);
  assert.equal(fetchScript.retryDelayMs(0, '9999'), 120000);
  assert.equal(fetchScript.retryDelayMs(0), 15000);
  assert.equal(fetchScript.retryDelayMs(1), 30000);
  assert.equal(fetchScript.retryDelayMs(3), 60000);
});

test('missing secret names are reported without values', function () {
  assert.deepEqual(fetchScript.missingSecretNames({}), ['TDX_CLIENT_ID', 'TDX_CLIENT_SECRET']);
  assert.deepEqual(fetchScript.missingSecretNames({ TDX_CLIENT_ID: 'abc', TDX_CLIENT_SECRET: '   ' }), ['TDX_CLIENT_SECRET']);
  assert.deepEqual(fetchScript.missingSecretNames({ TDX_CLIENT_ID: 'abc', TDX_CLIENT_SECRET: 'present' }), []);
});

test('search menus follow airports in the data and the date cap', function () {
  const dataset = {
    coverageEnd: '2027-03-28',
    airports: {},
    flights: [
      { orig: 'TPE', dest: 'NRT' },
      { orig: 'TSA', dest: 'KHH' },
      { orig: 'TPE', dest: 'DXB' }
    ]
  };
  assert.deepEqual(L.searchRegions(dataset).map(function (r) { return r.name; }), ['日本', '南亞/中東', '國內']);
  assert.deepEqual(L.departureAirports(dataset).map(function (a) { return a.iata; }), ['TPE', 'TSA', 'KHH', 'DXB', 'NRT']);
  assert.deepEqual(L.airportsForRegion(dataset, 'jp').map(function (a) { return a.iata; }), ['NRT']);
  assert.equal(L.airportMatchesFilter(L.airport('CTS'), '札'), true);
  assert.equal(L.airportMatchesFilter(L.airport('CTS'), 'cts'), true);
  assert.equal(L.airportMatchesFilter(L.airport('CTS'), 'sapporo'), true);
  assert.equal(L.airportMatchesFilter(L.airport('NRT'), '札'), false);
  assert.equal(L.coversRange({ start: '2026-12-10', end: '2027-01-10' }, '2026-12-10', '2027-01-10'), true);
  assert.equal(L.coversRange({ start: '2026-12-15', end: '2027-01-05' }, '2026-12-10', '2027-01-10'), false);
  const limit = L.searchLimit('2026-12-10', '2027-03-28');
  assert.deepEqual(limit, { min: '2026-12-10', max: '2027-03-10', from: '2026-12-10', to: '2027-01-10' });
  const short = L.searchLimit('2026-12-10', '2026-12-20');
  assert.equal(short.max, '2026-12-20');
  assert.equal(short.to, '2026-12-20');
  const dxb = L.filterSchedules({
    airports: {},
    flights: L.normalizeSchedules([
      raw({ ArrivalAirportID: 'DXB', DepartureTime: '16:00', ArrivalTime: '22:00' })
    ], { today: TODAY, horizon: '2027-03-10' })
  }, { today: TODAY, region: 'same', originQuery: 'TPE' });
  assert.equal(dxb.flights.length, 1);
});

test('calendar windows and weekday of 2026-12-10', function () {
  assert.equal(L.weekday('2026-12-10'), 4);
  assert.equal(L.addMonths('2026-12-10', 3), '2027-03-10');
  assert.equal(L.addMonths('2026-12-10', 6), '2027-06-10');
  assert.equal(L.addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(L.addMonths('2028-01-31', 1), '2028-02-29');
  assert.deepEqual(L.windowBounds(TODAY), { start: TODAY, end: '2027-03-10' });
  assert.deepEqual(L.windowBounds(TODAY, 6), { start: TODAY, end: '2027-03-10' });
});

test('expands operating days inside the schedule and the query', function () {
  const flight = L.normalizeSchedules([raw({
    AirlineID: 'BR',
    FlightNumber: 'BR12',
    ArrivalAirportID: 'SFO',
    Monday: true, Tuesday: false, Wednesday: true, Thursday: false, Friday: true, Saturday: false, Sunday: false
  })], { today: TODAY, horizon: '2027-06-10' })[0];
  assert.deepEqual(L.operatingDates(flight, '2026-12-10', '2026-12-16'), ['2026-12-11', '2026-12-14', '2026-12-16']);
  assert.equal(L.operatesOn(flight, '2026-12-10'), false);
  assert.equal(L.operatesOn(flight, '2027-03-28'), false);
  assert.equal(L.dayLabel(flight.days), '週一三五');
});

test('normalize keeps target airlines, codeshare, aircraft and drops cargo', function () {
  const supplements = L.collectSupplements([
    { AirlineID: 'CI', FlightNumber: '5101', IsCargo: 1, DepartureAirport: { AirportID: 'TPE' }, ArrivalAirport: { AirportID: 'HKG' } },
    { AirlineID: 'CI', FlightNumber: '100', IsCargo: 0, AircraftType: '359', DepartureAirport: { AirportID: 'TPE' }, ArrivalAirport: { AirportID: 'NRT' } }
  ]);
  const flights = L.normalizeSchedules([
    raw({ CodeShare: [{ AirlineID: 'AE', FlightNumber: '1001' }] }),
    raw({ AirlineID: 'AA', FlightNumber: 'AA1', ArrivalAirportID: 'LAX' }),
    raw({ AirlineID: 'CI', FlightNumber: 'CI5101', DepartureTime: '02:00', ArrivalAirportID: 'HKG' }),
    raw({ ScheduleEndDate: '2026-12-01T00:00:00+08:00', FlightNumber: 'CI9' }),
    { AirlineID: 'AE', FlightNumber: '331', DepartureAirportID: 'TSA', ArrivalAirportID: 'KHH', DepartureTime: '09:00', ArrivalTime: '10:15', IsCargo: 1, ScheduleStartDate: '2026-10-25', ScheduleEndDate: '2027-03-27', Monday: true }
  ], { today: TODAY, horizon: '2027-06-10', cargo: supplements.cargo, aircraft: supplements.aircraft });
  assert.deepEqual(flights.map(function (f) { return f.no; }), ['CI100']);
  assert.equal(flights[0].aircraft, '359');
  assert.deepEqual(flights[0].codeshare, ['AE1001']);
  assert.equal(flights[0].terminal, '2');
  assert.equal(L.isCargoNumber('CI5101', supplements.cargo), true);
  assert.equal(L.regionForNationality('日本'), 'jp');
});

test('filters combine airline, region, airport, Taiwan departure, date and time', function () {
  const dataset = L.buildDataset({
    flights: L.normalizeSchedules([
      raw(),
      raw({ AirlineID: 'CI', FlightNumber: 'CI101', DepartureAirportID: 'NRT', ArrivalAirportID: 'TPE', DepartureTime: '13:30', ArrivalTime: '17:00' }),
      raw({ AirlineID: 'BR', FlightNumber: 'BR12', ArrivalAirportID: 'SFO', DepartureTime: '23:40', ArrivalTime: '19:30+1', Monday: true, Tuesday: false, Wednesday: true, Thursday: false, Friday: true, Saturday: false, Sunday: false }),
      raw({ AirlineID: 'JX', FlightNumber: 'JX802', ArrivalAirportID: 'KIX', DepartureTime: '07:00', ArrivalTime: '10:40' }),
      raw({ AirlineID: 'IT', FlightNumber: 'IT250', ArrivalAirportID: 'ICN', DepartureTime: '06:20', ArrivalTime: '09:50' }),
      raw({ AirlineID: 'AE', FlightNumber: 'AE331', DepartureAirportID: 'TSA', ArrivalAirportID: 'KHH', DepartureTime: '09:00', ArrivalTime: '10:15' }),
      raw({ AirlineID: 'B7', FlightNumber: 'B7805', ArrivalAirportID: 'MZG', DepartureTime: '16:40', ArrivalTime: '17:35' })
    ], { today: TODAY, horizon: '2027-06-10' }),
    generatedAt: null,
    sample: true
  });
  assert.equal(dataset.sample, true);
  assert.equal(dataset.coverageEnd, '2027-03-27');

  const base = { today: TODAY, months: 6 };
  const japan = L.filterSchedules(dataset, Object.assign({}, base, { region: 'jp' }));
  assert.deepEqual(japan.flights.map(function (f) { return f.no; }).sort(), ['CI100', 'CI101', 'JX802']);
  const nea = L.filterSchedules(dataset, Object.assign({}, base, { region: 'nea' }));
  assert.ok(nea.flights.some(function (f) { return f.no === 'IT250'; }));
  assert.ok(!nea.flights.some(function (f) { return f.dest === 'SFO'; }));
  const home = L.filterSchedules(dataset, Object.assign({}, base, { region: 'tw' }));
  assert.deepEqual(home.flights.map(function (f) { return f.no; }).sort(), ['AE331', 'B7805']);

  assert.equal(L.filterSchedules(dataset, Object.assign({}, base, { airportQuery: '東京' })).flights.length, 2);
  assert.equal(L.filterSchedules(dataset, Object.assign({}, base, { airportQuery: 'tokyo' })).flights.length, 2);
  assert.equal(L.filterSchedules(dataset, Object.assign({}, base, { airportQuery: 'nrt' })).flights.length, 2);
  assert.equal(L.filterSchedules(dataset, Object.assign({}, base, { airportQuery: '高雄' })).flights.length, 1);

  const out = L.filterSchedules(dataset, Object.assign({}, base, { taiwanDepart: 'TPE', airlines: ['BR'], region: 'na' }));
  assert.deepEqual(out.flights.map(function (f) { return f.no; }), ['BR12']);
  assert.equal(L.filterSchedules(dataset, Object.assign({}, base, { taiwanDepart: 'TPE' })).flights.some(function (f) { return f.no === 'CI101'; }), false);

  const redEye = L.filterSchedules(dataset, Object.assign({}, base, { depFrom: '22:00', depTo: '02:00' }));
  assert.deepEqual(redEye.flights.map(function (f) { return f.no; }), ['BR12']);
  const morning = L.filterSchedules(dataset, Object.assign({}, base, { depFrom: '06:00', depTo: '09:00', airlines: ['JX'] }));
  assert.deepEqual(morning.flights.map(function (f) { return f.no; }), ['JX802']);

  const slice = L.filterSchedules(dataset, Object.assign({}, base, { dateFrom: '2026-12-11', dateTo: '2026-12-11', airlines: ['BR'] }));
  assert.equal(slice.departures, 1);
  const none = L.filterSchedules(dataset, Object.assign({}, base, { dateFrom: '2026-12-10', dateTo: '2026-12-10', airlines: ['BR'] }));
  assert.equal(none.departures, 0);

  const three = L.filterSchedules(dataset, Object.assign({}, base, { months: 6, airlines: ['CI'], originQuery: 'TPE', destQuery: 'NRT' }));
  assert.equal(three.windowEnd, '2027-03-10');
  assert.deepEqual(three.flights.map(function (f) { return f.no; }), ['CI100']);
  assert.ok(dataset.coverageEnd > three.windowEnd);
  const byNumber = L.sortFlights(dataset.flights, 'number').map(function (f) { return f.no; });
  assert.deepEqual(byNumber.slice(0, 3), ['AE331', 'B7805', 'BR12']);
  const grouped = L.groupDepartures(L.sortFlights(dataset.flights.filter(function (f) { return f.no === 'BR12'; }), 'time'), '2026-12-10', '2026-12-16', 10);
  assert.equal(grouped.total, 3);
  assert.deepEqual(grouped.groups.map(function (g) { return g.date; }), ['2026-12-11', '2026-12-14', '2026-12-16']);

  const routes = L.groupRoutes([
    { no: 'BR116', orig: 'TPE', dest: 'CTS', dep: '10:00', arr: '14:00', arrPlus: 0, days: [1, 3, 5], start: '2026-12-01', end: '2027-01-15' },
    { no: 'BR116', orig: 'TPE', dest: 'CTS', dep: '11:30', arr: '15:40', arrPlus: 0, days: [0, 6], start: '2027-01-16', end: '2027-03-10' },
    { no: 'BR166', orig: 'TPE', dest: 'CTS', dep: '08:00', arr: '12:10', arrPlus: 1, days: [0, 1, 2, 3, 4, 5, 6], start: '2026-12-10', end: '2027-03-10' }
  ], TODAY, '2027-03-10');
  assert.equal(routes.length, 1);
  assert.equal(routes[0].orig, 'TPE');
  assert.equal(routes[0].dest, 'CTS');
  assert.deepEqual(routes[0].rows.map(function (row) { return row.no + ' ' + row.dep; }), ['BR166 08:00', 'BR116 10:00', 'BR116 11:30']);
  assert.equal(routes[0].rows[0].showDates, false);
  assert.equal(routes[0].rows[0].arrPlus, 1);
  assert.equal(routes[0].rows[1].showDates, true);
  assert.equal(L.shortRange(routes[0].rows[1].start, routes[0].rows[1].end), '12/10–1/15');
  assert.equal(L.shortRange(routes[0].rows[2].start, routes[0].rows[2].end), '1/16–3/10');
});
