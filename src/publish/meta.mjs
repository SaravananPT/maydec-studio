// Instagram Reels + Facebook Page Reels via Graph API. Needs a PUBLIC video URL (GitHub release asset). Owner-connected tokens.
const G = 'https://graph.facebook.com/v21.0';
export const igReady = () => !!(process.env.IG_USER_ID && process.env.IG_ACCESS_TOKEN);
export const fbReady = () => !!(process.env.FB_PAGE_ID && process.env.FB_PAGE_TOKEN);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function instagramReel(videoUrl, caption) {
  const tok = encodeURIComponent(process.env.IG_ACCESS_TOKEN), id = process.env.IG_USER_ID;
  const c = await (await fetch(`${G}/${id}/media?access_token=${tok}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ media_type: 'REELS', video_url: videoUrl, caption: caption.slice(0, 2100), share_to_feed: true }) })).json();
  if (!c.id) throw new Error('ig container: ' + JSON.stringify(c).slice(0, 200));
  for (let i = 0; i < 40; i++) { const s = await (await fetch(`${G}/${c.id}?fields=status_code&access_token=${tok}`)).json(); if (s.status_code === 'FINISHED') break; if (s.status_code === 'ERROR') throw new Error('ig processing error'); await sleep(6000); }
  const p = await (await fetch(`${G}/${id}/media_publish?access_token=${tok}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ creation_id: c.id }) })).json();
  if (!p.id) throw new Error('ig publish: ' + JSON.stringify(p).slice(0, 200)); return { id: p.id };
}
export async function facebookReel(videoUrl, description) {
  const tok = process.env.FB_PAGE_TOKEN, page = process.env.FB_PAGE_ID;
  const s = await (await fetch(`${G}/${page}/video_reels?upload_phase=start&access_token=${tok}`, { method: 'POST' })).json();
  if (!s.video_id) throw new Error('fb start: ' + JSON.stringify(s).slice(0, 200));
  const u = await fetch(`https://rupload.facebook.com/video-upload/v21.0/${s.video_id}`, { method: 'POST', headers: { authorization: `OAuth ${tok}`, file_url: videoUrl } });
  if (!u.ok) throw new Error('fb upload ' + u.status);
  const f = await (await fetch(`${G}/${page}/video_reels?upload_phase=finish&video_id=${s.video_id}&video_state=PUBLISHED&description=${encodeURIComponent(description.slice(0, 2000))}&access_token=${tok}`, { method: 'POST' })).json();
  if (!f.success) throw new Error('fb finish: ' + JSON.stringify(f).slice(0, 200)); return { id: s.video_id };
}
