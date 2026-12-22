// Fuel keeps its log when the shared localStorage is full, and uses the Howler Pack's latest weigh-in (Dec 22, 2026).
// Run: python3 -m http.server 4400, then node tools/test_storage.js 4400
const { chromium } = require('playwright');
const URL = 'http://localhost:' + (process.argv[2] || 4400) + '/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const fill = () => { let i = 0, s = 'x'.repeat(1 << 20); while (s.length) { try { while (true) localStorage.setItem('filler_' + i++, s); } catch (e) {} s = s.slice(0, s.length >> 1); } };
const day = n => new Date(Date.now() - n * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Phoenix' });
const entry = (id, o) => Object.assign({ id, type: 'entry', date: day(0), meal: 'lunch', name: 'Food ' + id, servings: 1, serving: { label: '1' }, per: { kcal: 100, protein: 5, carbs: 5, fat: 5, fiber: 1 }, source: 'manual', createdAt: Date.now(), updatedAt: Date.now() }, o);
(async () => {
  const b = await chromium.launch(); const errs = [];
  const phone = async (seed, before) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.route(/api\.github\.com|fonts\.(googleapis|gstatic)|api\.anthropic\.com/, r => r.abort());
    await p.route('**/blank', r => r.fulfill({ contentType: 'text/html', body: 'x' })); await p.goto(URL + 'blank');
    await p.evaluate(s => { for (const k in s) localStorage.setItem(k, JSON.stringify(s[k])); }, seed || {});
    if (before) await c.addInitScript(before);
    await p.goto(URL); await p.waitForTimeout(700); return p;
  };
  const again = async p => { await p.waitForTimeout(150); await p.reload(); await p.waitForTimeout(700); };
  const live = p => p.evaluate(() => Object.values(Fuel.state.data.records).filter(r => !r.deleted).map(r => r.id).sort().join());
  const add = (p, e) => p.evaluate(e => { Fuel.state.data.records[e.id] = e; Fuel.saveData(); }, e);

  // ── storage
  let p = await phone({ fuel_data: { records: { a: entry('a') } }, fuel_settings: { targets: { kcal: 1700, protein: 120 } } });
  ok(await live(p) === 'a' && await p.evaluate(() => Fuel.KV.ok && !!Fuel.KV.mem.data.records.a), 'an existing log opens and is copied into the larger storage');
  await add(p, entry('b')); ok(await p.evaluate(() => !!JSON.parse(localStorage.getItem('fuel_data')).records.b), 'with room, both copies are written');
  await p.evaluate(fill);
  await add(p, entry('c')); await p.evaluate(() => { const r = Fuel.state.data.records; r.a = Object.assign({}, r.a, { deleted: true, updatedAt: Date.now() + 5 }); Fuel.saveData(); });
  ok(await p.evaluate(() => !JSON.parse(localStorage.getItem('fuel_data')).records.c), '(the shared space really is full)');
  await again(p); ok(await live(p) === 'b,c', 'full: a new entry survives reopening, and a deleted one stays deleted: ' + await live(p));
  ok(await p.evaluate(() => { const S = Fuel.state.settings; S.targets.kcal = 1555; S.note = 'x'.repeat(3000); return Fuel.Store.set('settings', S); }), 'full: a settings change is accepted');
  await again(p); ok(await p.evaluate(() => Fuel.state.settings.targets.kcal === 1555 && Fuel.state.settings.targets.protein === 120), 'and is the one read back');
  // a deletion older than the 60-day purge must not come back from the stale copy through a restore
  await p.evaluate(() => { const r = Fuel.state.data.records; r.a.updatedAt = Date.now() - 70 * 864e5; Fuel.state.data = Fuel.mergeRecords(Fuel.state.data, { records: {} }); });
  ok(await p.evaluate(() => !!Fuel.state.data.records.a && Fuel.state.data.records.a.deleted), 'full: an old deletion is kept, not purged');
  // clearing, through the button
  await p.click('#btn-settings'); await p.waitForTimeout(300); await p.getByText('Clear all data on this device').click(); await p.getByText('Erase', { exact: true }).click(); await p.waitForTimeout(200);
  await again(p); ok(await live(p) === '', 'Clear all data stays cleared after reopening');
  // cleared while the larger storage was unreachable: its old copy must not come back
  ok(await p.evaluate(() => Object.keys(Fuel.mergeStored({ records: {}, epoch: 9 }, { records: { z: { id: 'z', updatedAt: 1e15 } } }).records).length === 0), 'and an older copy cannot undo a clear');
  p = await phone({ fuel_data: { records: { a: entry('a') } } }, () => { Object.defineProperty(window, 'indexedDB', { value: undefined }); });
  await add(p, entry('b')); await again(p); ok(await live(p) === 'a,b', 'no IndexedDB at all: works as before');
  await p.evaluate(fill); await add(p, entry('c')); ok(await p.evaluate(() => /Storage is full/.test(document.body.innerText)), 'neither place has room: it says so');
  // slow IndexedDB: an entry logged before it answers is kept, and the older copy still arrives
  p = await phone({ fuel_data: { records: { a: entry('a') } } }); await add(p, entry('b')); await p.waitForTimeout(150);
  await p.evaluate(a => localStorage.setItem('fuel_data', JSON.stringify({ records: { a } })), entry('a'));
  await p.addInitScript(() => { const o = IDBFactory.prototype.open; IDBFactory.prototype.open = function (n, v) { if (n !== 'fuel_db') return o.apply(this, arguments); const f = {}; setTimeout(() => { const r = o.call(this, n, v); r.onupgradeneeded = e => f.onupgradeneeded(e); r.onsuccess = e => { f.result = r.result; f.onsuccess(e); }; }, 1500); return f; }; });
  await p.reload(); await p.waitForTimeout(500); ok(await live(p) === 'a' && await p.locator('#btn-settings').isVisible(), 'slow storage: the app opens straight away');
  await add(p, entry('q')); await p.waitForTimeout(1700); ok(await live(p) === 'a,b,q', 'and folds in the rest when it answers: ' + await live(p));
  // a dropped connection
  await p.evaluate(() => Fuel.KV.db.close()); await add(p, entry('r')); await p.waitForTimeout(1900); await p.evaluate(() => localStorage.removeItem('fuel_data')); await p.reload(); await p.waitForTimeout(2300);
  ok(/r/.test(await live(p)), 'a dropped connection is reopened and written: ' + await live(p));

  // ── weight
  const prof = { weightLb: 210, heightIn: 70, age: 45, sex: 'm', activity: 'sedentary', goalMode: 'steady' };
  p = await phone({ fuel_settings: { targets: { kcal: 1713 }, profile: prof } });
  ok(await p.evaluate(() => Fuel.currentWeightLb() === 210 && !Fuel.weightNudge()), 'no weigh-ins on the phone: the typed weight, no card');
  p = await phone({ fuel_settings: { targets: { kcal: 1713 }, profile: prof }, pack_weighins: [{ date: day(1), lbs: 190.4 }, { date: day(20), lbs: 209 }] });
  ok(await p.evaluate(() => Fuel.currentWeightLb()) === 190.4, 'the latest weigh-in wins');
  ok(await p.evaluate(() => Fuel.workoutKcal({ kind: 'walk', minutes: 60 }).kcal) === Math.round(3.8 * 190.4 * 0.4536), 'workout estimates use it');
  const card = await p.locator('#weight-nudge').innerText(); ok(/down 19\.6 lb/.test(card), 'card: ' + card.replace(/\s+/g, ' '));
  ok(await p.evaluate(() => { const t = Fuel.profileContext() + JSON.stringify(Fuel.driveData()); return !/190\.4/.test(t); }), 'the weigh-in is in no Claude prompt and no backup');
  await p.screenshot({ path: '/tmp/claude-0/fuel-nudge.png' }).catch(() => {});
  ok(await p.locator('#weight-nudge button').evaluateAll(x => x.every(b => b.getBoundingClientRect().height >= 44)), 'card buttons are 44px');
  await p.getByText('See targets').click(); await p.waitForTimeout(300);
  ok(await p.evaluate(() => Fuel.state.settings.targets.kcal) === 1713, 'opening the sheet changes nothing');
  await p.screenshot({ path: '/tmp/claude-0/fuel-targets.png' }).catch(() => {});
  await p.getByText('Apply to my targets').click(); await p.waitForTimeout(300);
  const k = await p.evaluate(() => Fuel.state.settings.targets.kcal); ok(k <= 1613 && k > 1600, 'Apply sets ' + k); ok(await p.locator('#weight-nudge .card').count() === 0, 'and the card goes');
  ok(await p.evaluate(() => Fuel.state.settings.profile.weightLb) === 210, 'the typed weight is left alone');
  p = await phone({ fuel_settings: { targets: { kcal: 1713 }, profile: prof }, pack_weighins: [{ date: day(1), lbs: 190 }] });
  await p.getByText('Not now').click(); await again(p); ok(await p.locator('#weight-nudge .card').count() === 0, 'Not now lasts');
  await p.evaluate(d => { localStorage.setItem('pack_weighins', JSON.stringify([{ date: d, lbs: 171 }])); document.dispatchEvent(new Event('visibilitychange')); }, day(0)); await p.waitForTimeout(400);
  ok(await p.locator('#weight-nudge .card').count() === 1, 'another 100 kcal, back from the Pack: it asks again');
  const card0 = async (lbs, o, why) => { p = await phone({ fuel_settings: { targets: { kcal: o.kcal || 1713 }, profile: Object.assign({}, prof, o.p) }, pack_weighins: [{ date: day(1), lbs }] }); ok(await p.locator('#weight-nudge .card').count() === (o.n || 0), why); };
  await card0(200, {}, 'down 10 lb: no card, it makes no real difference');
  await card0(230, {}, 'up 20 lb while losing: never told to eat more');
  await card0(230, { kcal: 2213, p: { goalMode: 'maintain' }, n: 1 }, 'up 20 lb while maintaining: offered');
  await card0(160, {}, 'a target below the floor is never offered');
  ok(errs.length === 0, 'no JS errors ' + JSON.stringify(errs));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
