// Scenes (1080×1920 PNG via Playwright) → slow-zoom clips → MP4 with narration (ffmpeg). Also writes captions.srt.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export const FFMPEG = process.env.FFMPEG || (existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : 'ffmpeg');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const BADGE = { asteroid: 'ASTEROID FLYBY', exoplanet: 'EXOPLANET SPOTLIGHT', spaceweather: 'SPACE WEATHER' };

function sceneHTML({ image, badge, date, text, big, credit, diagram }) {
  return `<html><body style="margin:0;width:1080px;height:1920px;overflow:hidden;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#05070d;color:#fff">
  ${image ? `<img src="${image}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:saturate(1.05)">` : ''}
  <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,7,13,.55) 0%,rgba(5,7,13,.05) 30%,rgba(5,7,13,.25) 55%,rgba(5,7,13,.92) 80%)"></div>
  <div style="position:absolute;top:120px;left:70px;right:70px;display:flex;justify-content:space-between;font-size:34px;letter-spacing:.12em;font-weight:700">
    <span style="background:#ffb020;color:#05070d;padding:10px 20px;border-radius:12px">${esc(badge)}</span><span style="opacity:.85">${esc(date)}</span></div>
  ${diagram || ''}
  <div style="position:absolute;left:70px;right:70px;bottom:330px;font-size:${big ? 86 : 64}px;font-weight:800;line-height:1.12;text-shadow:0 4px 24px rgba(0,0,0,.6)">${esc(text)}</div>
  <div style="position:absolute;left:70px;right:70px;bottom:150px;font-size:26px;opacity:.75;line-height:1.4">${esc(credit)}</div>
  </body></html>`;
}

// Earth–Moon–asteroid distance diagram, to scale along one axis.
export function distanceDiagram(ld) {
  const max = Math.max(ld * 1.15, 1.5), x = (v) => 90 + (v / max) * 900;
  return `<svg style="position:absolute;top:640px;left:0" width="1080" height="420" xmlns="http://www.w3.org/2000/svg">
  <line x1="90" y1="200" x2="990" y2="200" stroke="#ffffff55" stroke-width="4" stroke-dasharray="12 10"/>
  <circle cx="${x(0)}" cy="200" r="46" fill="#2e7bff"/><text x="${x(0)}" y="300" fill="#fff" font-size="34" text-anchor="middle">Earth</text>
  <circle cx="${x(1)}" cy="200" r="16" fill="#d9d9d9"/><text x="${x(1)}" y="140" fill="#fff" font-size="34" text-anchor="middle">Moon</text>
  <circle cx="${x(ld)}" cy="200" r="14" fill="#ffb020"/><text x="${x(ld)}" y="300" fill="#ffb020" font-size="36" font-weight="700" text-anchor="middle">${ld} × Moon distance</text>
  <text x="540" y="390" fill="#ffffffaa" font-size="26" text-anchor="middle">distances to scale · sizes not to scale</text></svg>`;
}

export async function renderEpisode({ dir, script, story, images, timings, date }) {
  mkdirSync(join(dir, 'scenes'), { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  const imgData = images.map((i) => (existsSync(i.file) ? `data:image/jpeg;base64,${readFileSync(i.file).toString('base64')}` : null));
  const lines = [script.hook, ...script.lines];
  const ld = Object.fromEntries(story.facts)['distance in lunar distances'];
  const files = [];
  for (let i = 0; i < lines.length; i++) {
    const img = imgData.length ? imgData[i % imgData.length] : null;
    const cred = images.length ? `Illustrative image: ${images[i % images.length].title} (${images[i % images.length].credit}, ${images[i % images.length].nasaId}) · Data: ${story.sources[0].label} · AI voice` : `Data: ${story.sources[0].label} · AI voice`;
    const diagram = story.format === 'asteroid' && /Moon distance/i.test(lines[i]) && ld ? distanceDiagram(parseFloat(ld)) : '';
    await page.setContent(sceneHTML({ image: diagram ? null : img, badge: BADGE[story.format] || 'SPACE', date, text: lines[i], big: i === 0, credit: cred, diagram }));
    const f = join(dir, 'scenes', `s${String(i).padStart(2, '0')}.png`); await page.screenshot({ path: f }); files.push(f);
  }
  await browser.close();

  // Each scene: slow zoom for exactly its narration time
  const parts = [];
  timings.timings.forEach((t, i) => {
    const d = (t.end - t.start).toFixed(3), frames = Math.ceil((t.end - t.start) * 30), out = join(dir, `clip${i}.mp4`);
    execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-loop', '1', '-i', files[i], '-t', d, '-vf', `scale=1188:2112,zoompan=z='min(zoom+0.0007,1.1)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=30,format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', out]);
    parts.push(out);
  });
  writeFileSync(join(dir, 'concat.txt'), parts.map((p) => `file '${p.split('/').pop()}'`).join('\n'));
  const final = join(dir, 'video.mp4');
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(dir, 'concat.txt'), '-i', join(dir, 'voice.wav'),
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', final]);
  const srt = timings.timings.map((t, i) => { const ts = (s) => new Date(s * 1000).toISOString().slice(11, 23).replace('.', ','); return `${i + 1}\n${ts(t.start)} --> ${ts(t.end)}\n${lines[i]}\n`; }).join('\n');
  writeFileSync(join(dir, 'captions.srt'), srt);
  return final;
}
