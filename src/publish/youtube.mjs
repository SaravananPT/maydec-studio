// YouTube Data API v3 resumable upload. Owner-connected OAuth (refresh token). Privacy defaults to PRIVATE.
import { readFileSync, statSync } from 'node:fs';
export const ready = () => !!(process.env.YT_CLIENT_ID && process.env.YT_CLIENT_SECRET && process.env.YT_REFRESH_TOKEN);
async function accessToken() {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.YT_CLIENT_ID, client_secret: process.env.YT_CLIENT_SECRET, refresh_token: process.env.YT_REFRESH_TOKEN, grant_type: 'refresh_token' }) });
  const j = await r.json(); if (!j.access_token) throw new Error('youtube token refresh failed: ' + JSON.stringify(j).slice(0, 200)); return j.access_token;
}
export async function upload(video, meta, { privacy = process.env.YT_PRIVACY || 'private' } = {}) {
  const tok = await accessToken();
  const body = { snippet: { title: meta.title.slice(0, 100), description: meta.description.slice(0, 4900), tags: meta.tags, categoryId: '28', defaultLanguage: 'en', defaultAudioLanguage: 'en' },
    status: { privacyStatus: privacy, selfDeclaredMadeForKids: false, containsSyntheticMedia: false } };
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', { method: 'POST',
    headers: { authorization: `Bearer ${tok}`, 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': 'video/mp4', 'x-upload-content-length': String(statSync(video).size) }, body: JSON.stringify(body) });
  const loc = init.headers.get('location'); if (!loc) throw new Error(`youtube init failed ${init.status}: ${(await init.text()).slice(0, 200)}`);
  const put = await fetch(loc, { method: 'PUT', headers: { 'content-type': 'video/mp4' }, body: readFileSync(video) });
  const j = await put.json(); if (!j.id) throw new Error('youtube upload failed: ' + JSON.stringify(j).slice(0, 200));
  return { id: j.id, url: `https://youtube.com/shorts/${j.id}`, privacy };
}
export async function stats(ids) {
  if (!ids.length) return {};
  const tok = await accessToken();
  const j = await (await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${ids.join(',')}`, { headers: { authorization: `Bearer ${tok}` } })).json();
  return Object.fromEntries((j.items || []).map((v) => [v.id, { views: +v.statistics.viewCount || 0, likes: +v.statistics.likeCount || 0, comments: +v.statistics.commentCount || 0 }]));
}
