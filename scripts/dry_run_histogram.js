// Read-only dry run: map a real sqlite with lib/mapper.js (no Mongo) and print a histogram keyed
// object_search_type|event_type|movement_type|action_detail. Used to reconcile against the Go port
// (warehouse-service TestLegacyHistory_RealFileHistogram).
//   node scripts/dry_run_histogram.js <file.sqlite> [out.json]
const sqlite3 = require('sqlite3');
const fs = require('fs');
const { mapRecords } = require('../lib/mapper');

const file = process.argv[2];
const out = process.argv[3] || '/tmp/legacy_history_js_histogram.json';
if (!file) {
  console.error('usage: node scripts/dry_run_histogram.js <file.sqlite> [out.json]');
  process.exit(1);
}
const db = new sqlite3.Database(file, sqlite3.OPEN_READONLY);
const all = (sql, params = []) =>
  new Promise((res, rej) => db.all(sql, params, (e, rows) => (e ? rej(e) : res(rows))));

(async () => {
  const mergedTable = process.env.MERGED_TABLE || 'eqhistormerged';
  const records = await all(`SELECT * FROM ${mergedTable} ORDER BY CHRONO ASC, DAT_CRE ASC, HEU_CRE ASC`);
  const docs = await mapRecords({
    records,
    queryDB: all,
    ctx: { clientId: 'cli_test', warehouseId: 'ware_test', companyId: 'cpn_test', mergedTable, migrationUser: '6625-Clémence God', runAt: 1700000000 },
  });
  const hist = {};
  for (const d of docs) {
    const k = `${d.object_search_type}|${d.event_type}|${d.movement_type}|${d.action_detail}`;
    hist[k] = (hist[k] || 0) + 1;
  }
  fs.writeFileSync(out, JSON.stringify({ total: docs.length, histogram: hist, keys: Object.keys(hist).sort() }, null, 2));
  console.log(`docs=${docs.length} histogram=${out}`);
  db.close();
})().catch((e) => { console.error(e); process.exit(1); });
