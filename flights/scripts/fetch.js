/* 用 TDX 金鑰抓定期時刻表，寫成 flights/data/schedule.json。金鑰只從環境變數讀，不進網頁。 */
'use strict';

const fs = require('fs');
const path = require('path');
const logic = require('../logic.js');

const TOKEN_URL = 'https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token';
const API = 'https://tdx.transportdata.tw/api/basic';
const OUT = path.join(__dirname, '..', 'data', 'schedule.json');
const AIRLINES = logic.AIRLINES.map(function (a) { return a.id; });

function shouldSkip(env) {
  env = env || process.env;
  return !String(env.TDX_CLIENT_ID || '').trim() || !String(env.TDX_CLIENT_SECRET || '').trim();
}

function airlineFilter() {
  return AIRLINES.map(function (id) { return "AirlineID eq '" + id + "'"; }).join(' or ');
}

async function token(id, secret) {
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: id,
    client_secret: secret
  });
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body
  });
  if (!res.ok) throw new Error('TDX 登入失敗 HTTP ' + res.status);
  const json = await res.json();
  if (!json.access_token) throw new Error('TDX 沒有回傳 access_token');
  return json.access_token;
}

async function paged(access, apiPath, filter) {
  const out = [];
  const seen = new Set();
  const top = 1000;
  for (let skip = 0; skip < 80000; skip += top) {
    const qs = new URLSearchParams({ '$format': 'JSON', '$top': String(top), '$skip': String(skip) });
    if (filter) qs.set('$filter', filter);
    const res = await fetch(API + apiPath + '?' + qs.toString(), {
      headers: { Authorization: 'Bearer ' + access, Accept: 'application/json' }
    });
    if (!res.ok) {
      const text = await res.text();
      const err = new Error(apiPath + ' HTTP ' + res.status + ' ' + text.slice(0, 160));
      err.status = res.status;
      throw err;
    }
    const data = await res.json();
    if (!Array.isArray(data) || !data.length) break;
    let fresh = 0;
    data.forEach(function (row) {
      const key = [row.AirlineID, row.FlightNumber, row.DepartureAirportID, row.ScheduleStartDate, row.DepartureTime, row.AirportID, row.FlightDate].join('|');
      if (seen.has(key)) return;
      seen.add(key);
      out.push(row);
      fresh++;
    });
    if (!fresh || data.length < top) break;
  }
  return out;
}

async function optionalRows(access, apiPath, filter) {
  try {
    return await paged(access, apiPath, filter);
  } catch (err) {
    console.warn('略過 ' + apiPath + '：' + err.message);
    return [];
  }
}

function readPrev() {
  try { return JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch (e) { return null; }
}

async function main() {
  if (shouldSkip(process.env)) {
    console.log('尚未設定 TDX_CLIENT_ID 或 TDX_CLIENT_SECRET，略過。');
    return;
  }
  const access = await token(process.env.TDX_CLIENT_ID.trim(), process.env.TDX_CLIENT_SECRET.trim());
  const filter = airlineFilter();
  let international;
  let domestic;
  try {
    international = await paged(access, '/v2/Air/GeneralSchedule/International', filter);
    domestic = await paged(access, '/v2/Air/GeneralSchedule/Domestic', filter);
  } catch (err) {
    console.warn('帶航空公司條件失敗，改抓全表再自行篩選：' + err.message);
    international = await paged(access, '/v2/Air/GeneralSchedule/International');
    domestic = await paged(access, '/v2/Air/GeneralSchedule/Domestic');
  }
  const supplements = [];
  for (const id of AIRLINES) {
    const daily = await optionalRows(access, '/v2/Air/DailyFlightSchedule/Domestic/' + id);
    supplements.push.apply(supplements, daily);
  }
  for (const airport of ['TPE', 'TSA', 'KHH', 'RMQ']) {
    const fids = await optionalRows(access, '/v2/Air/FIDS/Airport/Departure/' + airport, null);
    fids.forEach(function (row) {
      if (row.IsCargo === true || row.IsCargo === 1) supplements.push(row);
    });
  }
  let airports = [];
  try { airports = await paged(access, '/v2/Air/Airport'); } catch (err) { console.warn('機場名稱略過：' + err.message); }

  const extra = logic.collectSupplements(supplements);
  const today = logic.taipeiToday();
  const horizon = logic.addMonths(today, 6);
  const flights = logic.normalizeSchedules(international.concat(domestic), {
    today: today,
    horizon: horizon,
    cargo: extra.cargo,
    aircraft: extra.aircraft
  });
  const prev = readPrev();
  if (!flights.length && prev && prev.flights && prev.flights.length && !prev.sample) {
    throw new Error('TDX 回傳 0 筆可用班表，保留原來的 schedule.json');
  }
  const overlay = {};
  const needed = {};
  flights.forEach(function (f) { needed[f.orig] = true; needed[f.dest] = true; });
  airports.forEach(function (row) {
    const code = String(row.AirportID || row.AirportIATA || '').toUpperCase();
    if (!needed[code]) return;
    const zh = (row.AirportCityName && row.AirportCityName.Zh_tw) || (row.AirportName && row.AirportName.Zh_tw) || '';
    const en = (row.AirportCityName && row.AirportCityName.En) || (row.AirportName && row.AirportName.En) || '';
    const region = logic.regionForNationality(row.AirportNationality);
    if (zh || en || region) overlay[code] = { zh: zh, en: en, region: region };
  });
  const dataset = logic.buildDataset({
    flights: flights,
    generatedAt: new Date().toISOString(),
    sample: false,
    source: 'TDX',
    airports: overlay,
    cargoExcluded: extra.cargo.size
  });
  fs.writeFileSync(OUT, JSON.stringify(dataset, null, 2) + '\n');
  console.log('寫入 ' + flights.length + ' 個班表，收到 ' + (dataset.coverageEnd || '無') + '，排除貨機代碼 ' + extra.cargo.size + ' 個');
}

if (require.main === module) {
  main().catch(function (err) {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { shouldSkip: shouldSkip };
