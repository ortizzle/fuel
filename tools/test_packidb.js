// Fuel reads the Howler Pack's IndexedDB copy (pack_db) when localStorage has nothing, and never creates pack_db.
const { chromium } = require('playwright');
const URL = 'http://localhost:' + (process.argv[2] || 4400) + '/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  // 1. no Pack on this phone: Fuel opens fine and doesn't create pack_db
  let p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.route(/api\.github\.com|fonts\.(googleapis|gstatic)|api\.anthropic\.com/, r => r.abort());
  await p.goto(URL); await p.waitForTimeout(1500);
  ok(!(await p.evaluate(async () => (await indexedDB.databases()).some(d => d.name === 'pack_db'))), 'no Pack on the phone: Fuel never creates pack_db');
  // 2. the Pack's data and keys only in IndexedDB (localStorage was full when it saved them)
  p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.route(/api\.github\.com|fonts\.(googleapis|gstatic)|api\.anthropic\.com/, r => r.abort());
  await p.goto(URL); await p.waitForTimeout(500);
  await p.evaluate(() => new Promise(res => { const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Phoenix' }).format(new Date());
    const rq = indexedDB.open('pack_db', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
    rq.onsuccess = () => { const tx = rq.result.transaction('kv', 'readwrite'), st = tx.objectStore('kv');
      st.put({ records: { member_chris: { id: 'member_chris', type: 'member', mid: 'chris', name: 'Chris', order: 1 }, w1: { id: 'w1', type: 'workout', member: 'chris', date: d, act: 'bike', min: 40, updatedAt: Date.now() } } }, 'data');
      st.put('pg1', 'gist_id'); st.put('tok', 'gist_token'); st.put('chris', 'me'); st.put(180, 'goal_lb');
      tx.oncomplete = () => { rq.result.close(); res(); }; }; }));
  await p.reload(); await p.waitForTimeout(2500);
  await p.screenshot({ path: require('os').tmpdir() + '/fuel_idb.png' });
  const txt = await p.evaluate(() => document.body.innerText);
  ok(/Howler Pack/.test(txt), 'Pack sync keys kept only in IndexedDB still connect Fuel');
  ok(/40 min|Peloton Bike|Bike/.test(txt), 'a Pack workout stored only in IndexedDB shows in Fuel');
  ok(errs.length === 0, 'no JS errors ' + JSON.stringify(errs));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
