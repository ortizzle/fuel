#!/usr/bin/env node
/* Weekly Fuel digest from a Drive backup (fuel-YYYY-MM-DD.json). No Claude, no network:
   the same arithmetic the app's Kitchen card uses, plus last week's averages against the targets.
   Usage: node tools/digest.js <backup.json> [today YYYY-MM-DD]   → prints JSON { subject, text, html }
   Run weekly by a scheduled task that downloads the newest backup and emails the result. */
const fs = require('fs');
const file = process.argv[2];
if (!file) { console.error('usage: node tools/digest.js <backup.json> [YYYY-MM-DD]'); process.exit(1); }
const B = JSON.parse(fs.readFileSync(file, 'utf8'));
const recs = Object.values((B.data || B).records || {}).filter(r => r && !r.deleted);
const T = (B.settings && B.settings.targets) || {};
const today = process.argv[3] || new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Phoenix' }).format(new Date());

const addDays = (d, n) => { const [y, m, dd] = d.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, dd + n)); return t.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
const pretty = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const foodKey = e => e.barcode ? 'b:' + e.barcode : 'n:' + String(e.name || '').trim().toLowerCase() + '|' + String(e.brand || '').trim().toLowerCase();
const money = v => '$' + v.toFixed(2);
const serv = v => String(Math.round(v * 100) / 100);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const entries = recs.filter(r => r.type === 'entry');
const pantry = recs.filter(r => r.type === 'pantry');
const purchases = recs.filter(r => r.type === 'purchase').sort((a, b) => String(a.date).localeCompare(String(b.date)));

// The 7 days ending today: the digest goes out Sunday evening, so this is Monday–Sunday.
const from = addDays(today, -6), to = today;
const days = {};
for (const e of entries) if (e.date >= from && e.date <= to) {
  const m = Number(e.servings) || 1, p = e.per || {}, d = days[e.date] || (days[e.date] = { kcal: 0, protein: 0, fiber: 0, fat: 0 });
  for (const k of ['kcal', 'protein', 'fiber', 'fat']) d[k] += (Number(p[k]) || 0) * m;
}
const logged = Object.keys(days).sort(), n = logged.length;
const avg = k => n ? logged.reduce((a, d) => a + days[d][k], 0) / n : 0;
const hit = (k, under) => logged.filter(d => under ? days[d][k] <= T[k] : days[d][k] >= T[k] * 0.95).length;

// Cost: newest price per serving by food key, applied to last week's entries.
const cost = new Map();
for (const p of purchases) for (const it of p.items || []) if (it.costPer) cost.set(it.key, it.costPer);
let spent = 0, priced = 0, weekEntries = 0;
for (const e of entries) if (e.date >= from && e.date <= to) { weekEntries++; const c = cost.get(foodKey(e)); if (c) { spent += c * (Number(e.servings) || 1); priced++; } }

// Kitchen: same rules as kitchenState() in index.html.
// This phone's own log plus what the household's other phones report through the shared kitchen (`kuse`, servings only).
const kuse = recs.filter(r => r.type === 'kuse');
const used = r => { const k = r.key || foodKey(r); return entries.filter(e => e.date >= r.boughtOn && foodKey(e) === k).reduce((a, e) => a + (Number(e.servings) || 1), 0) +
  kuse.filter(u => u.key === k && u.since === r.boughtOn).reduce((a, u) => a + (Number(u.servings) || 0), 0); };
const soon = [], gone = [], buy = [];
for (const r of pantry) {
  if (r.out) { buy.push(r); continue; }
  if (!r.boughtOn || (r.snoozeUntil && r.snoozeUntil >= today)) continue;
  const u = used(r), age = daysBetween(r.boughtOn, today);
  if (r.bought && u >= r.bought) gone.push({ r, u });
  else if (r.shelfDays && r.shelfDays <= 21 && age >= r.shelfDays - 2) soon.push({ r, left: r.bought ? Math.max(0, r.bought - u) : null, by: addDays(r.boughtOn, r.shelfDays) });
}
soon.sort((a, b) => a.by.localeCompare(b.by));
const atHome = pantry.filter(r => !r.out).length;
const newPurchases = purchases.filter(p => p.date >= from);

// Compose.
const sections = [];
sections.push({ h: 'Past 7 days (' + pretty(from) + ' – ' + pretty(to) + ')', lines: n ? [
  n + ' of 7 days logged',
  'Calories ' + Math.round(avg('kcal')).toLocaleString() + ' a day' + (T.kcal ? ' vs ' + T.kcal.toLocaleString() + ' target · at or under on ' + hit('kcal', true) + ' of ' + n + ' days' : ''),
  'Protein ' + Math.round(avg('protein')) + ' g a day' + (T.protein ? ' vs ' + T.protein + ' g · hit on ' + hit('protein') + ' of ' + n : ''),
  'Fiber ' + Math.round(avg('fiber')) + ' g a day' + (T.fiber ? ' vs ' + T.fiber + ' g · hit on ' + hit('fiber') + ' of ' + n : ''),
  priced ? 'Food cost ' + money(spent) + ' for the ' + priced + ' of ' + weekEntries + ' entries with a price' : null
].filter(Boolean) : ['Nothing logged in the past 7 days.'] });
if (soon.length) sections.push({ h: 'Use soon', lines: soon.map(x => x.r.name + (x.left != null ? ' · ' + serv(x.left) + ' servings left' : '') + ' · ' + (x.by < today ? 'was best by ' : 'best by ') + pretty(x.by)) });
if (gone.length) sections.push({ h: 'Probably gone', lines: gone.map(x => x.r.name + ' · logged ' + serv(x.u) + ' of ' + serv(x.r.bought) + ' servings') });
if (buy.length) sections.push({ h: 'Shopping list', lines: buy.map(r => r.name + (r.brand ? ' (' + r.brand + ')' : '')) });
if (!pantry.length) sections.push({ h: 'Kitchen', lines: ['No groceries on your At home list yet. Add a receipt in Fuel (Add → Home → Receipt) and this email will start tracking what to use and buy.'] });
else sections.push({ h: 'Kitchen', lines: [atHome + (atHome === 1 ? ' food' : ' foods') + ' at home' + (newPurchases.length ? ' · ' + newPurchases.length + ' receipt' + (newPurchases.length > 1 ? 's' : '') + ' added (' + money(newPurchases.reduce((a, p) => a + (p.total || 0), 0)) + ')' : '')] });

const subject = 'Fuel weekly · ' + (soon.length ? soon.length + ' to use soon · ' : '') + (buy.length + gone.length ? (buy.length + gone.length) + ' to buy · ' : '') + (n ? Math.round(avg('protein')) + ' g protein avg' : 'nothing logged');
const text = sections.map(s => s.h.toUpperCase() + '\n' + s.lines.map(l => '- ' + l).join('\n')).join('\n\n') + '\n\nFrom your Fuel backup of ' + pretty(B.date || today) + '.';
const html = '<div style="font-family:Manrope,Arial,sans-serif;color:#172a45;max-width:560px">' +
  sections.map(s => '<h3 style="color:#8a5a2b;margin:18px 0 6px">' + esc(s.h) + '</h3><ul style="margin:0;padding-left:18px;line-height:1.5">' + s.lines.map(l => '<li>' + esc(l) + '</li>').join('') + '</ul>').join('') +
  '<p style="color:#6f7a8c;font-size:12px;margin-top:18px">From your Fuel backup of ' + esc(pretty(B.date || today)) + '. Open Fuel to mark things as ran out or still have it.</p></div>';
console.log(JSON.stringify({ subject, text, html }, null, 1));
