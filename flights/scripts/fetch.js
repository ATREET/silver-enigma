/* 用 TDX 金鑰抓定期時刻表，寫成 flights/data/schedule.json。金鑰只從環境變數讀，不進網頁。 */
'use strict';

const fs = require('fs');
const path = require('path');
const logic = require('../logic.js');

const TOKEN_URL = 'https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token';
const API = 'https://tdx.transportdata.tw/api/basic';
const OUT = path.join(__dirname, '..', 'data', 'schedule.json');
const AIRLINES = logic.AIRLINES.map(function (a) { return a.id; });

function missingSecretNames(env) {
  env = env || process.env;
  const missing = [];
  if (!String(env.TDX_CLIENT_ID || '').trim()) missing.push('TDX_CLIENT_ID');
  if (!String(env.TDX_CLIENT_SECRET || '').trim()) missing.push('TDX_CLIENT_SECRET');
  return missing;
}

function airlineFilter() {
  return AIRLINES.map(function (id) { return "AirlineID eq '" + id + "'"; }).join(' or ');
}

function retryDelayMs(attempt, retryAfterHeader) {
  const header = parseInt(retryAfterHeader, 10);
  if (Number.isFinite(header) && header > 0) return Math.min(header * 1000, 120000);
  const steps = [15000, 30000, 60000, 60000];
  return steps[Math.min(attempt, steps.length - 1)];
}

function sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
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
  const text = await res.text();
  let json = {};
  try { json = JSON.parse(text); } catch (e) { json = {}; }
  if (!res.ok || !json.access_token) {
    const code = json.error ? String(json.error) : '';
    const why = code === 'invalid_client'
      ? '金鑰被 TDX 拒絕（invalid_client）。請到 TDX 會員中心重新複製 Client Id 與 Client Secret，再到 GitHub 密鑰頁整段貼上。'
      : ('TDX 登入失敗 HTTP ' + res.status + (code ? '（' + code + '）' : '') + '。');
    throw new Error(why);
  }
  return json.access_token;
}

async function getJson(access, url) {
  const maxAttempts = 5;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    let res;
    try {
      res = await fetch(url, {
        headers: {
          Authorization: 'Bearer ' + access,
          Accept: 'application/json',
          'User-Agent': 'silver-enigma-flights'
        }
      });
    } catch (err) {
      if (attempt === maxAttempts - 1) throw new Error('連線 TDX 失敗：' + err.message);
      const wait = retryDelayMs(attempt);
      console.warn('連線 TDX 失敗，' + Math.round(wait / 1000) + ' 秒後重試。');
      await sleep(wait);
      continue;
    }
    if (res.status === 429 || res.status >= 500) {
      const wait = retryDelayMs(attempt, res.headers.get('retry-after'));
      if (attempt === maxAttempts - 1) {
        const err = new Error(res.status === 429
          ? 'TDX 回覆次數超過上限（HTTP 429）。請稍後再執行一次「更新航班班表」。'
          : 'TDX 暫時無法回應（HTTP ' + res.status + '）。請稍後再執行一次。');
        err.status = res.status;
        throw err;
      }
      console.warn('TDX HTTP ' + res.status + '，' + Math.round(wait / 1000) + ' 秒後重試。');
      await sleep(wait);
      continue;
    }
    if (!res.ok) {
      const text = await res.text();
      const err = new Error('HTTP ' + res.status + ' ' + text.slice(0, 160));
      err.status = res.status;
      throw err;
    }
    return res.json();
  }
}

async function paged(access, apiPath, filter) {
  const out = [];
  const seen = new Set();
  const top = 1000;
  for (let skip = 0; skip < 80000; skip += top) {
    if (skip) await sleep(1500);
    const qs = new URLSearchParams({ '$format': 'JSON', '$top': String(top), '$skip': String(skip) });
    if (filter) qs.set('$filter', filter);
    const data = await getJson(access, API + apiPath + '?' + qs.toString());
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

async function loadSchedules(access) {
  const filter = airlineFilter();
  let international = [];
  let domestic = [];
  try {
    international = await paged(access, '/v2/Air/GeneralSchedule/International', filter);
    await sleep(1500);
    domestic = await paged(access, '/v2/Air/GeneralSchedule/Domestic', filter);
  } catch (err) {
    if (err.status === 429 || err.status >= 500) throw err;
    console.warn('航空公司篩選失敗，改抓全表再自行篩選：' + err.message);
    international = [];
    domestic = [];
  }
  if (international.length || domestic.length) return { international: international, domestic: domestic };
  console.warn('航空公司篩選後是 0 筆，改抓全表再自行篩選。');
  try {
    international = await paged(access, '/v2/Air/GeneralSchedule/International');
    await sleep(1500);
    domestic = await paged(access, '/v2/Air/GeneralSchedule/Domestic');
    return { international: international, domestic: domestic };
  } catch (err) {
    if (err.status === 429) throw err;
    throw new Error('讀取 TDX 定期時刻表失敗：' + err.message);
  }
}

async function main() {
  const missing = missingSecretNames(process.env);
  if (missing.length) {
    throw new Error('沒有讀到密鑰 ' + missing.join('、') + '。請到 GitHub 倉庫 Settings → Secrets and variables → Actions，確認名字剛好是這個，並貼上 TDX 會員中心的 Client Id 或 Client Secret，然後重新執行「更新航班班表」。');
  }
  const access = await token(process.env.TDX_CLIENT_ID.trim(), process.env.TDX_CLIENT_SECRET.trim());
  const loaded = await loadSchedules(access);
  const international = loaded.international;
  const domestic = loaded.domestic;
  console.log('國際定期時刻表 ' + international.length + ' 筆，國內 ' + domestic.length + ' 筆');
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
  if (!flights.length) {
    throw new Error('TDX 沒有回傳任何可用的客運班表（0 筆），沒有覆寫 schedule.json。');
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
  const counts = {};
  flights.forEach(function (flight) { counts[flight.al] = (counts[flight.al] || 0) + 1; });
  console.log('寫入 ' + flights.length + ' 個班表，' + (dataset.coverageStart || '') + ' 到 ' + (dataset.coverageEnd || '') + '，排除貨機代碼 ' + extra.cargo.size + ' 個');
  console.log('各航空公司：' + AIRLINES.map(function (id) { return id + ' ' + (counts[id] || 0); }).join('，'));
}

if (require.main === module) {
  main().catch(function (err) {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { missingSecretNames: missingSecretNames, retryDelayMs: retryDelayMs };
