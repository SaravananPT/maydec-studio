// Pulls per-video stats, then adjusts format weights by evidence (median views), with minimum samples. Never by video count.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import * as yt from './publish/youtube.mjs';
const read = (p, d) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d);
const episodes = read('data/episodes.json', []), strategy = read('data/strategy.json', { weights: { asteroid: 1, exoplanet: 1, spaceweather: 1 }, history: [] });
const MIN_SAMPLES = 5, AGE_DAYS = 3;
if (yt.ready()) {
  const ids = episodes.map((e) => e.published?.youtube?.id).filter(Boolean);
  const s = await yt.stats(ids);
  for (const e of episodes) if (s[e.published?.youtube?.id]) e.stats = { ...s[e.published.youtube.id], at: new Date().toISOString() };
  writeFileSync('data/episodes.json', JSON.stringify(episodes, null, 1));
}
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const mature = episodes.filter((e) => e.stats && (Date.now() - new Date(e.date)) / 864e5 >= AGE_DAYS);
const byFormat = {}; for (const e of mature) (byFormat[e.format] ||= []).push(e.stats.views);
const overall = median(mature.map((e) => e.stats.views));
const changes = [];
for (const [f, views] of Object.entries(byFormat)) {
  if (views.length < MIN_SAMPLES || !overall) continue;
  const ratio = median(views) / overall, w = Math.min(3, Math.max(0.2, +(ratio).toFixed(2)));
  if (Math.abs(w - (strategy.weights[f] ?? 1)) > 0.1) { changes.push(`${f}: weight ${strategy.weights[f] ?? 1} → ${w} (median ${median(views)} vs ${overall} overall, n=${views.length})`); strategy.weights[f] = w; }
}
if (changes.length) strategy.history.push({ at: new Date().toISOString(), changes });
writeFileSync('data/strategy.json', JSON.stringify(strategy, null, 1));
console.log(changes.length ? changes.join('\n') : `no changes (${mature.length} mature videos with stats; need ≥${MIN_SAMPLES} per format)`);
