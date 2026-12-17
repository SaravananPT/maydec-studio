// NOAA Space Weather Prediction Center (US Government, public domain).
export async function fetchSpaceWeather() {
  const kp = await (await fetch('https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json')).json();
  const rows = (Array.isArray(kp[0]) ? kp.slice(1).map(([time_tag, kpv, observed]) => ({ time_tag, kp: kpv, observed })) : kp);
  const future = rows.filter((r) => String(r.observed).includes('predicted') && new Date(r.time_tag + 'Z') > Date.now());
  const peak = future.sort((a, b) => +b.kp - +a.kp)[0];
  let flares = [];
  try { flares = await (await fetch('https://services.swpc.noaa.gov/json/goes/primary/xray-flares-7-day.json')).json(); } catch {}
  const strong = flares.filter((f) => /^[MX]/.test(f.max_class || '')).sort((a, b) => (b.max_class > a.max_class ? 1 : -1));
  return { peakKp: peak ? +peak.kp : null, peakTime: peak?.time_tag, strongestFlare: strong[0] || null, flareCountMX: strong.length };
}
export const gScale = (kp) => (kp >= 9 ? 'G5 (extreme)' : kp >= 8 ? 'G4 (severe)' : kp >= 7 ? 'G3 (strong)' : kp >= 6 ? 'G2 (moderate)' : kp >= 5 ? 'G1 (minor)' : 'below storm level');
export function spaceWeatherFacts(w) {
  const f = [['forecast peak planetary K-index', `Kp ${w.peakKp} around ${w.peakTime} UTC`], ['NOAA geomagnetic storm scale', gScale(w.peakKp)],
    ['what it means', w.peakKp >= 7 ? 'auroras may be seen far from the poles, possibly at mid-latitudes' : w.peakKp >= 5 ? 'auroras possible at higher latitudes than usual' : 'auroras mostly confined to polar regions']];
  if (w.strongestFlare) f.push(['strongest recent solar flare', `${w.strongestFlare.max_class} class, peaking ${w.strongestFlare.max_time} UTC`], ['M- and X-class flares in the last 7 days', String(w.flareCountMX)]);
  return { headline: `Geomagnetic outlook: Kp ${w.peakKp}`, format: 'spaceweather', facts: f, imageQuery: 'aurora',
    sources: [{ label: 'NOAA Space Weather Prediction Center', url: 'https://www.swpc.noaa.gov/' }] };
}
