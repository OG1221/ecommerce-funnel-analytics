const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('../docs/data.js');

const input = process.argv[2];
if (!input || process.argv.length !== 3) {
  console.error('Usage: node scripts/snapshot.cjs funnel.csv');
  process.exit(1);
}

try {
  const rows = parse(fs.readFileSync(input, 'utf8'));
  const output = path.join(__dirname, '../docs/snapshot.js');
  fs.writeFileSync(output, `window.FUNNEL_SNAPSHOT = ${JSON.stringify(rows)};\n`);
  console.log(`Saved ${rows.length} aggregate rows to ${output}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
