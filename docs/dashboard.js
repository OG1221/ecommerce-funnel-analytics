const byId = id => document.getElementById(id);
const count = new Intl.NumberFormat('ru-RU');
const percent = new Intl.NumberFormat('ru-RU', { style: 'percent', maximumFractionDigits: 2 });
const rate = (numerator, denominator) => denominator ? percent.format(numerator / denominator) : '–';
const filters = ['from', 'to', 'device', 'source'];
const steps = [
  ['sessions', 'Все сессии'],
  ['viewed', 'Просмотр товара'],
  ['carted', 'Добавление в корзину'],
  ['checked_out', 'Начало оформления'],
  ['purchased', 'Покупка'],
];
let data = [];

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function selectOptions(id, field) {
  const values = [...new Set(data.map(row => row[field]))].sort();
  byId(id).replaceChildren(new Option('Все', ''), ...values.map(value => new Option(value, value)));
}

function render() {
  const from = byId('from').value;
  const to = byId('to').value;
  const device = byId('device').value;
  const source = byId('source').value;
  const rows = data.filter(row => (!from || row.session_date >= from) && (!to || row.session_date <= to) &&
    (!device || row.device === device) && (!source || row.first_touch_source === source));
  const total = FunnelData.aggregate(rows).get('total');
  byId('empty').hidden = Boolean(total);
  byId('empty').textContent = from && to && from > to
    ? 'Дата начала должна быть раньше даты окончания или совпадать с ней.'
    : 'За выбранный период и сегмент сессий нет.';
  byId('results').hidden = !total;
  if (!total) return;

  byId('sessions').textContent = count.format(total.sessions);
  byId('purchase-rate').textContent = rate(total.any_purchase, total.sessions);
  byId('purchase-count').textContent = `${count.format(total.any_purchase)} из ${count.format(total.sessions)} сессий`;
  byId('funnel-rate').textContent = rate(total.purchased, total.sessions);
  byId('funnel-count').textContent = `${count.format(total.purchased)} из ${count.format(total.sessions)} сессий`;

  byId('funnel').replaceChildren(...steps.map(([field, title], index) => {
    const item = element('li');
    const detail = element('div', null, 'step-detail');
    const value = total[field];
    const conversion = index ? ` · переход ${rate(value, total[steps[index - 1][0]])}` : '';
    detail.append(element('strong', title), element('span', `${count.format(value)}${conversion}`));
    const track = element('div', null, 'track');
    const fill = element('div', null, 'fill');
    track.setAttribute('aria-hidden', 'true');
    fill.style.width = `${100 * value / total.sessions}%`;
    track.append(fill);
    item.append(detail, track);
    return item;
  }));

  const groups = [...FunnelData.aggregate(rows, byId('dimension').value)];
  groups.sort((left, right) => right[1].sessions - left[1].sessions || left[0].localeCompare(right[0]));
  byId('segments').replaceChildren(...groups.map(([name, group]) => {
    const header = element('th', name);
    header.scope = 'row';
    const row = element('tr');
    row.append(header, element('td', count.format(group.sessions)),
      element('td', rate(group.any_purchase, group.sessions)), element('td', rate(group.purchased, group.sessions)));
    return row;
  }));
}

function load(rows, label) {
  data = rows;
  const dates = data.map(row => row.session_date).sort();
  for (const id of ['from', 'to']) {
    byId(id).min = dates[0];
    byId(id).max = dates[dates.length - 1];
  }
  selectOptions('device', 'device');
  selectOptions('source', 'first_touch_source');
  byId('status').textContent = label;
  byId('dashboard').hidden = false;
  reset();
}

function reset() {
  for (const id of filters) byId(id).value = '';
  byId('from').value = byId('from').min;
  byId('to').value = byId('to').max;
  byId('dimension').value = 'device';
  render();
}

for (const id of [...filters, 'dimension']) byId(id).addEventListener('change', render);
byId('reset').addEventListener('click', reset);
byId('csv').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    load(FunnelData.parse(await file.text()), `Открыта выгрузка ${file.name}.`);
  } catch (error) {
    byId('status').textContent = error.message;
  } finally {
    event.target.value = '';
  }
});

if (window.FUNNEL_SNAPSHOT) {
  load(FunnelData.parse(window.FUNNEL_SNAPSHOT), 'Данные публичной выборки GA4 из BigQuery.');
} else {
  byId('status').textContent = 'Для просмотра результатов открой CSV, полученный запросом funnel.sql.';
}
