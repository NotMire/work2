import { loadMeals } from './neis.js';

const form = document.querySelector('#date-form');
const dateInput = document.querySelector('#meal-date');
const previousDay = document.querySelector('#previous-day');
const nextDay = document.querySelector('#next-day');
const mealGrid = document.querySelector('#meals');
const resultDate = document.querySelector('#result-date');
const status = document.querySelector('#status');
const allergyGuide = document.querySelector('#allergy-guide');

const localDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const displayDate = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  weekday: 'long',
});
const allergens = [
  '난류', '우유', '메밀', '땅콩', '대두', '밀', '고등어', '게', '새우', '돼지고기',
  '복숭아', '토마토', '아황산류', '호두', '닭고기', '쇠고기', '오징어', '조개류', '잣',
];

let activeRequest;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderMeal(meal) {
  const article = element('article', 'meal-card');
  article.dataset.meal = meal.code;
  const header = element('header', 'meal-header');
  const name = element('h3', 'meal-name', meal.name);
  header.append(name);
  if (meal.calories) header.append(element('span', 'calories', meal.calories.replace(/kcal/i, 'kcal')));
  article.append(header);

  const menu = element('ul', 'menu');
  for (const dish of meal.dishes) menu.append(element('li', '', dish));
  article.append(menu);
  if (!meal.dishes.length) article.append(element('p', 'missing-menu', '등록된 메뉴가 없습니다.'));

  const groups = [
    ['영양 정보', meal.nutrition],
    ['원산지', meal.origins],
  ].filter(([, values]) => values.length);
  if (groups.length) {
    const details = element('details', 'meal-details');
    details.append(element('summary', '', groups.map(([label]) => label).join(' · ')));
    const content = element('div', 'details-content');
    for (const [label, values] of groups) {
      const list = element('ul', 'info-list');
      for (const value of values) list.append(element('li', '', value));
      content.append(element('h4', '', label), list);
    }
    details.append(content);
    article.append(details);
  }
  return article;
}

function updateDayButtons() {
  previousDay.disabled = !dateInput.validity.valid || dateInput.value === dateInput.min;
  nextDay.disabled = !dateInput.validity.valid || dateInput.value === dateInput.max;
}

async function fetchMeals(date, signal) {
  if (document.documentElement.dataset.mealSource === 'server') {
    const response = await fetch('/api/meals?' + new URLSearchParams({ date }), { signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data.meals;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    return await loadMeals(date, { signal: AbortSignal.any([signal, controller.signal]) });
  } catch {
    throw new Error('나이스에서 급식 정보를 불러오지 못했습니다. 잠시 후 다시 조회해 주세요.');
  } finally {
    clearTimeout(timeout);
  }
}

async function lookup() {
  if (!dateInput.reportValidity()) return;
  const date = dateInput.value;
  activeRequest?.abort();
  const request = new AbortController();
  activeRequest = request;

  updateDayButtons();
  resultDate.dateTime = date;
  resultDate.textContent = displayDate.format(new Date(date + 'T00:00:00+09:00'));
  mealGrid.replaceChildren();
  mealGrid.setAttribute('aria-busy', 'true');
  allergyGuide.hidden = true;
  allergyGuide.open = false;
  status.textContent = '급식 정보를 불러오는 중입니다…';

  try {
    const meals = await fetchMeals(date, request.signal);
    if (request.signal.aborted) return;

    mealGrid.replaceChildren(...meals.map(renderMeal));
    status.textContent = meals.length ? '' : '이 날짜에 등록된 급식이 없습니다.';
    allergyGuide.hidden = !meals.some(meal => meal.dishes.length);
  } catch (error) {
    if (request.signal.aborted) return;
    status.textContent = error instanceof TypeError || error instanceof SyntaxError
      ? '급식 정보를 불러오지 못했습니다. 잠시 후 다시 조회해 주세요.'
      : error.message;
  } finally {
    if (activeRequest === request) mealGrid.setAttribute('aria-busy', 'false');
  }
}

function changeDay(offset) {
  const current = new Date(dateInput.value + 'T00:00:00Z');
  current.setUTCDate(current.getUTCDate() + offset);
  dateInput.value = current.toISOString().slice(0, 10);
  lookup();
}

form.addEventListener('submit', event => {
  event.preventDefault();
  lookup();
});
dateInput.addEventListener('input', updateDayButtons);
previousDay.addEventListener('click', () => changeDay(-1));
nextDay.addEventListener('click', () => changeDay(1));
document.querySelector('#today').addEventListener('click', () => {
  dateInput.value = localDate.format(new Date());
  lookup();
});

document.querySelector('#allergens').append(...allergens.map(name => element('li', '', name)));
dateInput.value = localDate.format(new Date());
lookup();

