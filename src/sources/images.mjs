// NASA Image and Video Library (no key). Rights filter: NASA-produced only; skip anything crediting ESA/ESO/JAXA/CSA, ©, or third parties.
const BLOCK = /(©|copyright|\bESA\b|\bESO\b|JAXA|\bCSA\b|Roscosmos|courtesy of|getty|reuters|\bAP\b)/i;
export async function findImages(query, n = 4) {
  const j = await (await fetch(`https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}&media_type=image`)).json();
  const out = [];
  for (const it of j.collection?.items || []) {
    const d = it.data?.[0]; if (!d) continue;
    const credit = [d.secondary_creator, d.photographer, d.center].filter(Boolean).join(' / ');
    const text = `${d.title} ${d.description || ''} ${credit}`;
    if (BLOCK.test(text)) continue;
    // Real asset list per item (sizes vary); prefer large → medium → orig
    let assets = [];
    try { assets = await (await fetch(it.href)).json(); } catch { continue; }
    const pickUrl = ['~large.jpg', '~medium.jpg', '~orig.jpg'].map((sfx) => assets.find((a) => a.endsWith(sfx))).find(Boolean);
    if (!pickUrl) continue;
    out.push({ nasaId: d.nasa_id, title: d.title, credit: d.secondary_creator || d.photographer || `NASA ${d.center || ''}`.trim(),
      center: d.center, page: `https://images.nasa.gov/details/${encodeURIComponent(d.nasa_id)}`,
      url: pickUrl.replace(/^http:/, 'https:'),
      license: 'NASA media: generally not subject to copyright in the US (NASA Media Usage Guidelines); no NASA endorsement implied' });
    if (out.length >= n) break;
  }
  return out;
}
