// NASA Exoplanet Archive TAP (public, no key). Planetary Systems Composite table.
export async function fetchExoplanets() {
  const q = `select pl_name,hostname,sy_dist,pl_rade,pl_bmasse,pl_orbper,pl_eqt,disc_year,discoverymethod,disc_facility from pscomppars where pl_rade is not null and pl_orbper is not null and sy_dist is not null and disc_year >= 2015`;
  const url = `https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query=${encodeURIComponent(q)}&format=json`;
  const rows = await (await fetch(url)).json();
  return rows.map((p) => ({ format: 'exoplanet', id: `exoplanet-${p.pl_name.replace(/\W+/g, '')}`, ...p }));
}
// Interestingness: Earth-sized, temperate, nearby, recent.
export const exoScore = (p) => (p.pl_rade < 1.8 ? 3 : 0) + (p.pl_eqt && p.pl_eqt > 180 && p.pl_eqt < 320 ? 4 : 0) + (p.sy_dist < 50 ? 2 : 0) + (p.disc_year >= 2024 ? 2 : 0);
export function exoplanetFacts(p) {
  const ly = Math.round(p.sy_dist * 3.26156);
  const f = [
    ['planet', p.pl_name], ['host star', p.hostname], ['distance', `${ly.toLocaleString('en-US')} light-years (${Math.round(p.sy_dist)} parsecs)`],
    ['radius', `${(+p.pl_rade).toFixed(2)} times Earth's radius`], ['year length (orbital period)', `${(+p.pl_orbper).toFixed(2)} Earth days`],
    ['discovered', `${p.disc_year} by the ${p.discoverymethod} method`], ['discovery facility', p.disc_facility],
  ];
  if (p.pl_bmasse) f.push(['mass', `${(+p.pl_bmasse).toFixed(2)} times Earth's mass`]);
  if (p.pl_eqt) f.push(['equilibrium temperature', `about ${Math.round(p.pl_eqt)} K (${Math.round(p.pl_eqt - 273.15)} °C), a model estimate that ignores atmosphere`]);
  return { headline: p.pl_name, format: 'exoplanet', facts: f, imageQuery: 'exoplanet illustration',
    sources: [{ label: 'NASA Exoplanet Archive (Planetary Systems Composite Parameters)', url: `https://exoplanetarchive.ipac.caltech.edu/overview/${encodeURIComponent(p.pl_name)}` }] };
}
