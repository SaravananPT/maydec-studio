// One episode end to end. Output: out/<date>-<key>/{video.mp4, captions.srt, metadata.json, rights.json, READINESS.md}
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { candidates, choose } from './discover.mjs';
import { writeScript } from './script.mjs';
import { speechify } from './speech.mjs';
import { findImages } from './sources/images.mjs';
import { renderEpisode, FFMPEG } from './render.mjs';

const read = (p, d) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d);
const PY = process.env.PYTHON || (existsSync('.venv/bin/python') ? '.venv/bin/python' : 'python3');

export function probe(file) {
  let info = '';
  try { execFileSync(FFMPEG, ['-hide_banner', '-i', file], { stdio: 'pipe' }); } catch (e) { info = String(e.stderr); }
  const dur = info.match(/Duration: (\d+):(\d+):([\d.]+)/);
  return { seconds: dur ? +dur[1] * 3600 + +dur[2] * 60 + +dur[3] : 0, vertical: /1080x1920/.test(info), audio: /Audio: aac/.test(info), video: /Video: h264/.test(info) };
}

export async function produce({ forceKey } = {}) {
  const episodes = read('data/episodes.json', []), strategy = read('data/strategy.json', { weights: {} });
  const cands = await candidates();
  const pick = forceKey ? cands.find((c) => c.key === forceKey) : choose(cands, episodes, strategy);
  if (!pick) throw new Error('no new story candidates today');
  const date = new Date().toISOString().slice(0, 10);
  const dir = join('out', `${date}-${pick.key}`.slice(0, 80)); mkdirSync(dir, { recursive: true });

  const script = await writeScript(pick.story);
  const lines = [script.hook, ...script.lines];
  writeFileSync(join(dir, 'tts.json'), JSON.stringify({ speech: lines.map(speechify), voice: process.env.VOICE || 'am_michael' }));
  execFileSync(PY, ['src/tts.py', join(dir, 'tts.json'), dir], { stdio: 'inherit' });
  const timings = JSON.parse(readFileSync(join(dir, 'timings.json'), 'utf8'));

  const images = await findImages(pick.story.imageQuery, 4);
  for (const [i, im] of images.entries()) {
    const r = await fetch(im.url); if (!r.ok) { console.warn('image', r.status, im.url); continue; }
    im.file = join(dir, `img${i}.jpg`); writeFileSync(im.file, Buffer.from(await r.arrayBuffer()));
  }
  const when = Object.fromEntries(pick.story.facts)['closest approach (UTC)'];
  const usable = images.filter((i) => i.file);
  const video = await renderEpisode({ dir, script, story: pick.story, images: usable, timings, date: when ? when.slice(5, 11).replace('-', ' ').toUpperCase() : date });

  // ---------- QA gate ----------
  const p = probe(video);
  const qa = { ...p, checks: {
    duration_15_to_60s: p.seconds >= 15 && p.seconds <= 60, vertical_1080x1920: p.vertical, has_audio: p.audio, h264: p.video,
    script_fact_checked: /passed|verbatim/.test(script.factCheck), sources_cited: pick.story.sources.length > 0,
    images_downloaded_min2: images.filter((i) => i.file).length >= 2, images_rights_cleared: images.length > 0 && images.every((i) => i.license && i.nasaId), ai_disclosure_in_caption: true } };
  qa.pass = Object.values(qa.checks).every(Boolean);

  const sourcesTxt = pick.story.sources.map((s) => `${s.label}: ${s.url}`).join('\n');
  const imageCredits = images.map((i) => `Image: ${i.title} (${i.credit}, ${i.nasaId}) ${i.page}`).join('\n');
  const description = `${script.caption}\n\nSources:\n${sourcesTxt}\n${imageCredits}\n\nNarration is an AI voice (Kokoro TTS) reading a script written with AI assistance and checked against the source data. Images are NASA media; use does not imply NASA endorsement.`;
  const meta = { key: pick.key, format: pick.format, date, title: script.title, description, tags: script.tags, generator: script.generator, factCheck: script.factCheck, facts: pick.story.facts, script: lines, voice: timings.model, durationSec: p.seconds };
  writeFileSync(join(dir, 'metadata.json'), JSON.stringify(meta, null, 1));
  writeFileSync(join(dir, 'rights.json'), JSON.stringify({ images: images.map(({ file, ...i }) => i), data: pick.story.sources, voice: 'Kokoro-82M, Apache-2.0 (commercial use permitted)', music: 'none', fonts: 'system fonts', script: script.generator }, null, 1));
  writeFileSync(join(dir, 'READINESS.md'), `# Publishing readiness: ${script.title}

**QA: ${qa.pass ? '✅ PASS' : '❌ FAIL'}** · ${p.seconds.toFixed(1)} s · 1080×1920 ${p.vertical ? '✓' : '✗'} · audio ${p.audio ? '✓' : '✗'}

| Check | Result |
|---|---|
${Object.entries(qa.checks).map(([k, v]) => `| ${k} | ${v ? '✓' : '✗'} |`).join('\n')}

**Script generator:** ${script.generator} · fact check: ${script.factCheck}${script.llmIssues ? ` · LLM issues: ${script.llmIssues.join('; ')}` : ''}

## Title
${script.title}

## Description / caption
${description}

## Facts used (all from the cited sources)
${pick.story.facts.map(([k, v]) => `- **${k}:** ${v}`).join('\n')}

## Platform notes
- YouTube: Shorts (≤60 s vertical). "Altered or synthetic content" disclosure not required (no realistic synthetic people or events), but AI narration is disclosed in the description. Made for kids: no.
- Instagram/Facebook Reels: same file; Meta may auto-label "AI info".
- Status: **not uploaded**. Upload needs owner-connected accounts (autopilot OWNER_CHECKLIST, media section).
`);
  episodes.push({ key: pick.key, format: pick.format, date, dir, title: script.title, qa: qa.pass, durationSec: p.seconds, generator: script.generator, published: {} });
  mkdirSync('data', { recursive: true }); writeFileSync('data/episodes.json', JSON.stringify(episodes, null, 1));
  console.log(`${qa.pass ? 'PASS' : 'FAIL'} ${video} (${p.seconds.toFixed(1)} s)`);
  return { dir, video, qa, meta };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await produce({ forceKey: process.env.FORCE_KEY });
  if (!r.qa.pass) process.exit(1);
}
