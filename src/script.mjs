// Original narration from verified facts only. LLM (GitHub Models, free) writes; validators enforce grounding; template fallback.
// Free-tier LLM providers (OpenAI-compatible). GitHub Models was shut down (endpoint now returns a bare "OK"), so it's not used.
// Order: Gemini (owner's free AI Studio key) → Cloudflare Workers AI (free daily allocation) → template fallback.
const PROVIDERS = [
  { name: 'gemini', ready: () => process.env.GEMINI_API_KEY, url: () => 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', key: () => process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || 'gemini-2.5-flash' },
  { name: 'cloudflare', ready: () => process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ACCOUNT_ID, url: () => `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/v1/chat/completions`, key: () => process.env.CLOUDFLARE_API_TOKEN, model: process.env.CF_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast' },
];
let MODEL = 'none';
const BANNED = /(guarantee|you won't believe|shocking|doomsday|will hit earth|end of the world|scientists are baffled|nobody knows|secret|click|subscribe now|NASA warns)/i;

async function llm(messages, temperature = 0.8) {
  const errors = [];
  for (const p of PROVIDERS.filter((x) => x.ready())) {
    try {
      const r = await fetch(p.url(), { method: 'POST', headers: { authorization: `Bearer ${p.key()}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model: p.model, messages, temperature, response_format: { type: 'json_object' } }) });
      const text = await r.text();
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${text.slice(0, 160)}`);
      const content = JSON.parse(text).choices[0].message.content.replace(/^```(json)?|```$/g, '').trim();
      MODEL = `${p.name}:${p.model}`; return JSON.parse(content);
    } catch (e) { errors.push(`${p.name}: ${e.message}`); }
  }
  throw new Error(errors.length ? errors.join(' | ') : 'no LLM provider connected (GEMINI_API_KEY or Cloudflare token)');
}

// Every number in the script must appear in the facts (allowing formatting differences); words-for-numbers checked too.
export function ungroundedNumbers(text, facts) {
  const norm = (s) => s.replace(/,/g, '');
  const factNums = new Set((norm(facts.map(([, v]) => v).join(' ')).match(/\d+(\.\d+)?/g) || []).map(Number));
  const allowed = new Set([1, 2, 3, 4, 5, 10, 100, 2026, 2027]); // small counting words & year
  return (norm(text).match(/\d+(\.\d+)?/g) || []).map(Number).filter((n) => !factNums.has(n) && !allowed.has(n) && ![...factNums].some((f) => Math.abs(f - n) / Math.max(1, f) < 0.02 || Math.round(f) === n));
}

export function validate(s, story) {
  const problems = [];
  const all = [s.title, s.hook, ...(s.lines || []), s.caption].join(' ');
  const words = (s.lines || []).join(' ').split(/\s+/).length + (s.hook || '').split(/\s+/).length;
  if (!s.title || s.title.length > 90) problems.push('title missing or > 90 chars');
  if (!Array.isArray(s.lines) || s.lines.length < 4 || s.lines.length > 9) problems.push('need 4–9 lines');
  if (words < 70 || words > 150) problems.push(`narration ${words} words (want 70–150, ≈30–55 s)`);
  if (BANNED.test(all)) problems.push(`clickbait/fearmongering phrase: ${all.match(BANNED)[0]}`);
  const bad = ungroundedNumbers(all, story.facts);
  if (bad.length) problems.push(`numbers not in facts: ${bad.join(', ')}`);
  return problems;
}

export function templateScript(story) {
  const f = Object.fromEntries(story.facts);
  if (story.format === 'asteroid') return { title: `Asteroid ${story.headline} passes Earth safely`, hook: `An asteroid called ${story.headline} is about to pass Earth.`,
    lines: [`At closest approach it will be ${f['distance from Earth']} away.`, `That is ${f['distance in lunar distances']}.`, `It is moving at ${f['relative speed']}.`, `That's ${f['speed vs airliner']}.`, `Its size: ${f['estimated size']}.`, `${f.risk}`, `Data from NASA's Center for Near-Earth Object Studies.`] };
  if (story.format === 'exoplanet') return { title: `${story.headline}: a world ${f.distance} away`, hook: `Meet ${story.headline}, a planet orbiting another star.`,
    lines: Object.entries(f).filter(([k]) => k !== 'planet').map(([k, v]) => `Its ${k}: ${v}.`).slice(0, 7) };
  return { title: story.headline, hook: `Here's today's space weather.`, lines: story.facts.map(([k, v]) => `${k}: ${v}.`) };
}

export async function writeScript(story, { attempts = 3 } = {}) {
  const sys = `You write narration for a 35–50 second vertical science video for a general audience. Use ONLY the facts provided; do not add any other numbers, dates, names or claims. Be vivid but accurate; no fear-mongering, no clickbait, no "subscribe" asks. Explain why the facts matter using simple comparisons that are already in the facts. Output JSON: {"title": "<=80 chars, specific, no ALL CAPS", "hook": "first sentence, <=15 words", "lines": ["4-8 short sentences, one idea each"], "caption": "2-3 sentence description for the post, ending with the data source name", "tags": ["5-8 lowercase tags"]}`;
  const user = `Format: ${story.format}\nFacts:\n${story.facts.map(([k, v]) => `- ${k}: ${v}`).join('\n')}\nSource: ${story.sources.map((s) => s.label).join('; ')}`;
  let feedback = '', last;
  for (let i = 0; i < attempts; i++) {
    try {
      const s = await llm([{ role: 'system', content: sys }, { role: 'user', content: user + feedback }]);
      const problems = validate(s, story);
      if (!problems.length) {
        // Second pass: independent fact check, sentence by sentence
        const v = await llm([{ role: 'system', content: 'You are a strict fact checker. For each sentence, answer whether it is fully supported by the facts. Output JSON {"unsupported": ["sentence", ...]}' }, { role: 'user', content: `Facts:\n${story.facts.map(([k, val]) => `- ${k}: ${val}`).join('\n')}\n\nSentences:\n${[s.hook, ...s.lines].map((x) => `- ${x}`).join('\n')}` }], 0);
        if (!v.unsupported?.length) return { ...s, generator: MODEL, attempts: i + 1, factCheck: 'passed (independent LLM check + number grounding)' };
        feedback = `\n\nYour previous draft had unsupported sentences: ${v.unsupported.join(' | ')}. Rewrite using only the facts.`;
        last = v.unsupported;
      } else { feedback = `\n\nYour previous draft failed checks: ${problems.join('; ')}. Fix them.`; last = problems; }
    } catch (e) { last = [e.message]; break; }
  }
  const t = templateScript(story);
  return { ...t, caption: `${t.title}. Data: ${story.sources.map((s) => s.label).join('; ')}.`, tags: ['space', 'science', 'astronomy', story.format], generator: 'template', factCheck: 'template (facts verbatim)', llmIssues: last };
}
