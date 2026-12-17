// JPL SBDB Close-Approach Data API (public, no key). https://ssd-api.jpl.nasa.gov/doc/cad.html
const LD_KM = 384400, AU_KM = 149597870.7;
// Diameter from absolute magnitude H for an albedo range (standard NEO estimate, same method as NASA NeoWs)
export const diameterRangeM = (H) => [0.25, 0.05].map((p) => Math.round((1329 / Math.sqrt(p)) * 10 ** (-H / 5) * 1000));

export async function fetchAsteroids({ days = 10, maxLD = 10 } = {}) {
  const url = `https://ssd-api.jpl.nasa.gov/cad.api?date-min=now&date-max=%2B${days}&dist-max=${maxLD}LD&sort=dist&fullname=true&diameter=true`;
  const j = await (await fetch(url)).json();
  const idx = Object.fromEntries(j.fields.map((f, i) => [f, i]));
  return (j.data || []).map((r) => {
    const H = +r[idx.h], distAU = +r[idx.dist];
    const [dMin, dMax] = r[idx.diameter] ? [Math.round(+r[idx.diameter] * 1000), Math.round(+r[idx.diameter] * 1000)] : diameterRangeM(H);
    return {
      format: 'asteroid', id: `asteroid-${r[idx.des].replace(/\W+/g, '')}-${r[idx.cd].slice(0, 11)}`,
      name: r[idx.fullname].trim(), designation: r[idx.des], when: r[idx.cd], // TDB, ≈ UTC within a minute
      distanceKm: Math.round(distAU * AU_KM), distanceLD: +(distAU * AU_KM / LD_KM).toFixed(2),
      speedKms: +(+r[idx.v_rel]).toFixed(1), diameterMinM: dMin, diameterMaxM: dMax, measuredDiameter: !!r[idx.diameter],
      sources: [{ label: 'NASA/JPL Center for Near-Earth Object Studies (SBDB close-approach data)', url: `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(r[idx.des])}` }],
    };
  });
}

export function asteroidFacts(a) {
  const speedKmh = Math.round(a.speedKms * 3600);
  return {
    headline: a.name, format: 'asteroid',
    facts: [
      ['object', a.name], ['closest approach (UTC)', a.when],
      ['distance from Earth', `${a.distanceKm.toLocaleString('en-US')} km`], ['distance in lunar distances', `${a.distanceLD} times the Earth–Moon distance`],
      ['relative speed', `${a.speedKms} km/s (${speedKmh.toLocaleString('en-US')} km/h)`],
      ['estimated size', a.measuredDiameter ? `${a.diameterMinM} m` : `${a.diameterMinM}–${a.diameterMaxM} m (estimated from brightness)`],
      ['speed vs airliner', `about ${Math.round(speedKmh / 900)} times a typical airliner cruise speed of 900 km/h`],
      ['risk', 'This is a predicted safe flyby; it will pass at the distance shown and does not hit Earth.'],
    ],
    sources: a.sources, imageQuery: 'asteroid',
  };
}
