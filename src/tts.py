"""Kokoro-82M (Apache-2.0) via kokoro-onnx: one WAV per line + timings JSON. Usage: tts.py in.json outdir"""
import json, sys, os, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
MODELS = os.environ.get("KOKORO_DIR", os.path.join(os.path.dirname(__file__), "..", "models"))
k = Kokoro(os.path.join(MODELS, "kokoro-v1.0.onnx"), os.path.join(MODELS, "voices-v1.0.bin"))
spec = json.load(open(sys.argv[1])); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
voice, speed = spec.get("voice", "am_michael"), spec.get("speed", 1.0)
timings, t, sr_out = [], 0.0, 24000
pieces = []
for i, line in enumerate(spec["speech"]):
    samples, sr = k.create(line, voice=voice, speed=speed, lang="en-us")
    gap = np.zeros(int(sr * 0.28), dtype=samples.dtype)
    seg = np.concatenate([samples, gap]); pieces.append(seg); sr_out = sr
    d = len(seg) / sr; timings.append({"i": i, "start": round(t, 3), "end": round(t + d, 3)}); t += d
sf.write(os.path.join(out, "voice.wav"), np.concatenate(pieces), sr_out)
json.dump({"timings": timings, "duration": round(t, 3), "voice": voice, "model": "Kokoro-82M (Apache-2.0)"}, open(os.path.join(out, "timings.json"), "w"), indent=1)
print(f"voice {t:.1f}s, {len(timings)} lines")
