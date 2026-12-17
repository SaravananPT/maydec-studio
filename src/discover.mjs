// Picks today's story: newsworthiness × novelty × format weights (from data/strategy.json, tuned by analytics).
import { readFileSync, existsSync } from 'node:fs';
import { fetchAsteroids, asteroidFacts } from './sources/asteroids.mjs';
import { fetchExoplanets, exoScore, exoplanetFacts } from './sources/exoplanets.mjs';
import { fetchSpaceWeather, spaceWeatherFacts } from './sources/spaceweather.mjs';

const read = (p, d) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d);

export async function candidates() {
  const out = [];
  const safe = async (f) => { try { return await f(); } catch (e) { console.warn('source failed:', e.message); return null; } };
  const asts = (await safe(() => fetchAsteroids())) || [];
  for (const a of asts.filter((x) => new Date(x.when.replace(/-(\w{3})-/, ' $1 ') + ' UTC') > Date.now())) {
    // closer + bigger = more newsworthy
    out.push({ key: a.id, format: 'asteroid', news: Math.min(10, 3 + 10 / Math.max(0.3, a.distanceLD) + a.diameterMaxM / 50), story: asteroidFacts(a) });
  }
  const w = await safe(fetchSpaceWeather);
  if (w?.peakKp >= 5 || w?.strongestFlare?.max_class?.startsWith('X')) out.push({ key: `spaceweather-${w.peakTime}`, format: 'spaceweather', news: 4 + w.peakKp, story: spaceWeatherFacts(w) });
  const exos = (await safe(fetchExoplanets)) || [];
  for (const p of exos.filter((x) => exoScore(x) >= 7).slice(0, 200)) out.push({ key: p.id, format: 'exoplanet', news: exoScore(p) / 2, story: exoplanetFacts(p) });
  return out;
}

export function choose(cands, episodes = [], strategy = { weights: {} }) {
  const done = new Set(episodes.map((e) => e.key));
  const lastFormat = episodes.at(-1)?.format;
  const scored = cands.filter((c) => !done.has(c.key)).map((c) => ({
    ...c, score: c.news * (strategy.weights?.[c.format] ?? 1) * (c.format === lastFormat ? 0.6 : 1), // variety: avoid same format twice in a row
  }));
  return scored.sort((a, b) => b.score - a.score)[0] || null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const c = await candidates();
  const pick = choose(c, read('data/episodes.json', []), read('data/strategy.json', { weights: {} }));
  console.log(`${c.length} candidates →`, pick?.format, pick?.key, pick?.score?.toFixed(2));
}
