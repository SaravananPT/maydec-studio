# Maydec Studio

Automated, data-driven space-science Shorts. Each episode is built from **new, verifiable data** (NASA/JPL close approaches, NASA Exoplanet Archive, NOAA SWPC) and NASA media. No reused clips and no invented facts.

Pipeline (`.github/workflows/produce.yml`, daily):
1. **Discover**: score today's candidates for newsworthiness × novelty × learned format weights (`src/discover.mjs`)
2. **Script**: free-tier LLM (Gemini → Cloudflare Workers AI) writes from the facts only. Validators reject invented numbers, clickbait and wrong lengths, then an independent LLM fact check runs. A fact-verbatim template is the fallback (`src/script.mjs`)
3. **Voice**: Kokoro-82M (Apache-2.0) via kokoro-onnx (`src/tts.py`)
4. **Visuals**: NASA Image Library (rights-filtered; anything crediting ESA/ESO/JAXA/© is skipped; images labelled "Illustrative"), plus generated to-scale diagrams (`src/render.mjs`)
5. **QA gate**: duration, format, audio, fact check, sources, rights, AI disclosure → `READINESS.md`
6. **Store**: draft GitHub release (owner-only) and an Actions artifact
7. **Publish**: YouTube (private unless `PUBLISH_PUBLIC=true`), Instagram Reels and Facebook Reels (public mode only). Only platforms the owner has connected
8. **Optimize**: per-video stats → format weights, using medians with a minimum of 5 samples per format (`src/optimize.mjs`)

Local run: `node src/produce.mjs` (needs `.venv` with kokoro-onnx, `models/`, and ffmpeg). Tests: `npm test`.
