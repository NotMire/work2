import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const school = {
  office: 'C10',
  code: '7150107',
};
const endpoint = 'https://open.neis.go.kr/hub/mealServiceDietInfo';
const assets = {
  '/': ['index.html', 'text/html'],
  '/styles.css': ['styles.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'],
};

function send(response, status, type, body) {
  response.writeHead(status, {
    'Content-Type': type + '; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(body);
}

function isDate(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function lines(value) {
  return (value || '').split(/<br\s*\/?>|\r?\n/gi).map(line => line.trim()).filter(Boolean);
}

async function loadMeals(date) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    Type: 'json',
    pIndex: '1',
    pSize: '5',
    ATPT_OFCDC_SC_CODE: school.office,
    SD_SCHUL_CODE: school.code,
    MLSV_YMD: date.replaceAll('-', ''),
  });
  if (process.env.NEIS_API_KEY) url.searchParams.set('KEY', process.env.NEIS_API_KEY);

  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('NEIS HTTP ' + response.status);

  const data = await response.json();
  if (data.RESULT?.CODE === 'INFO-200') return [];
  const rows = data.mealServiceDietInfo?.find(part => Array.isArray(part.row))?.row;
  if (!rows) throw new Error('NEIS response: ' + (data.RESULT?.CODE || 'unexpected format'));

  return rows.map(row => ({
    code: Number(row.MMEAL_SC_CODE),
    name: row.MMEAL_SC_NM,
    dishes: lines(row.DDISH_NM),
    calories: row.CAL_INFO || '',
    nutrition: lines(row.NTR_INFO),
    origins: lines(row.ORPLC_INFO).filter(line => !/^비고\s*:\s*$/.test(line)),
  })).sort((a, b) => a.code - b.code);
}

const server = createServer(async (request, response) => {
  const { pathname, searchParams } = new URL(request.url, 'http://localhost');
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return send(response, 405, 'text/plain', 'Method not allowed');
  }

  if (pathname === '/api/meals') {
    const date = searchParams.get('date');
    response.setHeader('Cache-Control', 'no-store');
    if (!isDate(date)) {
      return send(response, 400, 'application/json', JSON.stringify({ error: '올바른 날짜를 입력해 주세요.' }));
    }
    try {
      const meals = await loadMeals(date);
      return send(response, 200, 'application/json', JSON.stringify({ date, meals }));
    } catch (error) {
      console.error(error.message);
      return send(response, 502, 'application/json', JSON.stringify({ error: '나이스에서 급식 정보를 불러오지 못했습니다. 잠시 후 다시 조회해 주세요.' }));
    }
  }

  const asset = Object.hasOwn(assets, pathname) && assets[pathname];
  if (!asset) return send(response, 404, 'text/plain', 'Not found');
  const [filename, type] = asset;
  try {
    const body = await readFile(new URL('./public/' + filename, import.meta.url));
    return send(response, 200, type, body);
  } catch {
    return send(response, 500, 'text/plain', 'Unable to load the application');
  }
});

const port = Number(process.env.PORT || 3000);
server.listen(port, '127.0.0.1', () => {
  console.log('부산중앙고등학교 급식표 · http://127.0.0.1:' + server.address().port);
});

