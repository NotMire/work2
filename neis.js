const school = {
  office: 'C10',
  code: '7150107',
};
const endpoint = 'https://open.neis.go.kr/hub/mealServiceDietInfo';

function lines(value) {
  return (value || '').split(/<br\s*\/?>|\r?\n/gi).map(line => line.trim()).filter(Boolean);
}

export async function loadMeals(date, { key, signal = AbortSignal.timeout(10000) } = {}) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    Type: 'json',
    pIndex: '1',
    pSize: '5',
    ATPT_OFCDC_SC_CODE: school.office,
    SD_SCHUL_CODE: school.code,
    MLSV_YMD: date.replaceAll('-', ''),
  });
  if (key) url.searchParams.set('KEY', key);

  const response = await fetch(url, { signal });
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
