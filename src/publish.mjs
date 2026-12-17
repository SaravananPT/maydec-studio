// Publishes QA-passed, unpublished episodes to connected platforms. Public posting only when PUBLISH_PUBLIC=true (owner switch).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import * as yt from './publish/youtube.mjs';
import * as meta from './publish/meta.mjs';
const episodes = existsSync('data/episodes.json') ? JSON.parse(readFileSync('data/episodes.json', 'utf8')) : [];
const PUBLIC = process.env.PUBLISH_PUBLIC === 'true';
const releaseUrl = (e) => process.env.RELEASE_BASE && `${process.env.RELEASE_BASE}/${e.date}-${e.format}.mp4`; // set by workflow after creating the release
let failures = 0;
for (const e of episodes.filter((x) => x.qa && existsSync(join(x.dir, 'video.mp4')))) {
  const m = JSON.parse(readFileSync(join(e.dir, 'metadata.json'), 'utf8')), video = join(e.dir, 'video.mp4');
  e.published ||= {};
  const tryPost = async (name, ok, fn) => {
    if (e.published[name] || !ok) { if (!ok) console.log(`${name}: not connected`); return; }
    try { e.published[name] = { ...(await fn()), at: new Date().toISOString() }; console.log(`${name}: published`, JSON.stringify(e.published[name])); }
    catch (err) { failures++; console.log(`${name}: ERROR ${err.message}`); }
  };
  await tryPost('youtube', yt.ready(), () => yt.upload(video, m, { privacy: PUBLIC ? 'public' : 'private' }));
  if (PUBLIC && releaseUrl(e)) {
    const cap = `${m.title}\n\n${m.description}\n\n${m.tags.map((t) => '#' + t.replace(/\s+/g, '')).join(' ')}`;
    await tryPost('instagram', meta.igReady(), () => meta.instagramReel(releaseUrl(e), cap));
    await tryPost('facebook', meta.fbReady(), () => meta.facebookReel(releaseUrl(e), cap));
  }
}
writeFileSync('data/episodes.json', JSON.stringify(episodes, null, 1));
if (failures) process.exitCode = 1;
