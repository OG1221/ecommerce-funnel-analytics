(function () {
  const dimensions = ['session_date', 'device', 'first_touch_source'];
  const measures = ['sessions', 'viewed', 'carted', 'checked_out', 'purchased', 'any_purchase'];

  function csvRows(text) {
    const source = text.replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;
    for (let index = 0; index < source.length; index += 1) {
      const character = source[index];
      if (character === '"') {
        if (quoted && source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = !quoted;
        }
      } else if (!quoted && (character === ',' || character === '\n' || character === '\r')) {
        row.push(field);
        field = '';
        if (character !== ',') {
          if (character === '\r' && source[index + 1] === '\n') index += 1;
          if (row.some(Boolean)) rows.push(row);
          row = [];
        }
      } else {
        field += character;
      }
    }
    if (quoted) throw new Error('В CSV есть незакрытая кавычка.');
    if (row.length || field) rows.push([...row, field]);
    return rows;
  }

  function parse(text) {
    const [header = [], ...body] = csvRows(text);
    const columns = [...dimensions, ...measures];
    const positions = columns.map(column => header.indexOf(column));
    if (positions.includes(-1) || new Set(header).size !== header.length || !body.length) {
      throw new Error('Ожидается непустая CSV-выгрузка результата funnel.sql.');
    }
    const keys = new Set();
    return body.map((values, index) => {
      const row = Object.fromEntries(columns.map((key, i) => [key, values[positions[i]]]));
      const validCounts = measures.every(key => /^\d+$/.test(row[key]) && Number.isSafeInteger(Number(row[key])));
      if (values.length !== header.length || !/^\d{4}-\d{2}-\d{2}$/.test(row.session_date) ||
          !row.device || !row.first_touch_source || !validCounts) {
        throw new Error(`В строке ${index + 2} неверный формат даты, сегмента или счётчиков.`);
      }
      for (const key of measures) row[key] = Number(row[key]);
      const { sessions, viewed, carted, checked_out, purchased, any_purchase } = row;
      if (!(sessions > 0 && sessions >= viewed && viewed >= carted && carted >= checked_out &&
            checked_out >= purchased && sessions >= any_purchase && any_purchase >= purchased)) {
        throw new Error(`В строке ${index + 2} нарушен порядок счётчиков воронки.`);
      }
      const key = JSON.stringify(dimensions.map(dimension => row[dimension]));
      if (keys.has(key)) throw new Error(`В строке ${index + 2} повторяется комбинация даты и сегмента.`);
      keys.add(key);
      return row;
    });
  }

  function aggregate(rows, dimension) {
    const totals = new Map();
    for (const row of rows) {
      const key = dimension ? row[dimension] : 'total';
      if (!totals.has(key)) totals.set(key, Object.fromEntries(measures.map(field => [field, 0])));
      const group = totals.get(key);
      for (const field of measures) group[field] += row[field];
    }
    return totals;
  }

  const api = { parse, aggregate };
  if (typeof module !== 'undefined') module.exports = api;
  else window.FunnelData = api;
}());
