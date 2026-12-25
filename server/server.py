import tempfile
from pathlib import Path
import numpy as np
import librosa
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse

app = FastAPI(title="BeatLab Analyzer")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
MAJOR_PROFILE = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
MINOR_PROFILE = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
RELATIVE_MAP = {
    "C": "Am", "Am": "C", "C#": "A#m", "A#m": "C#", "D": "Bm", "Bm": "D",
    "D#": "Cm", "Cm": "D#", "E": "C#m", "C#m": "E", "F": "Dm", "Dm": "F",
    "F#": "D#m", "D#m": "F#", "G": "Em", "Em": "G", "G#": "Fm", "Fm": "G#",
    "A": "F#m", "F#m": "A", "A#": "Gm", "Gm": "A#", "B": "G#m", "G#m": "B",
}

UI_HTML = """<!doctype html>
<html lang="ru"><head><meta charset="utf-8" /><title>BeatLab</title>
<style>
body{margin:0;font-family:system-ui,sans-serif;background:#0d1017;color:#eef2ff}
.wrap{max-width:720px;margin:40px auto;padding:0 16px;display:grid;gap:14px}
.card{background:#151a26;border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:18px;display:grid;gap:12px}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.big{font-size:32px;font-weight:700}
.muted{color:#9aa4bf;font-size:13px}.chips{display:flex;gap:6px;flex-wrap:wrap}
.chip{background:#0d1017;border:1px solid rgba(255,255,255,.12);border-radius:999px;padding:4px 10px;font-size:12px}
button{background:#5b8cff;color:#091022;border:0;border-radius:8px;padding:9px 14px;font-weight:600;cursor:pointer}
</style></head><body><div class="wrap"><div class="card">
<div class="row" style="justify-content:space-between"><strong>BeatLab Analyzer</strong><span id="status" class="muted">Готово</span></div>
<div class="row"><input id="file" type="file" accept="audio/*" /><button id="run" type="button">Анализ</button></div>
</div><div class="card"><div class="row" style="gap:28px">
<div><div class="muted">BPM</div><div id="bpm" class="big">—</div></div>
<div><div class="muted">KEY</div><div id="key" class="big">—</div></div>
<div><div class="muted">CONFIDENCE</div><div id="conf" class="big">—</div></div>
</div><div id="rel" class="muted"></div><div id="chips" class="chips"></div></div></div>
<script>
const fEl=document.getElementById("file"),sEl=document.getElementById("status");
async function run(){const f=fEl.files?.[0];if(!f)return;sEl.textContent="Анализ...";const fd=new FormData();fd.append("file",f);
try{const r=await fetch("/analyze",{method:"POST",body:fd});const d=await r.json();if(!r.ok)throw new Error(d.detail||r.status);
bpm.textContent=d.bpm;key.textContent=d.key;conf.textContent=Math.round((d.key_confidence||0)*100)+"%";
rel.textContent=d.relative_key?"Relative: "+d.relative_key:"";
chips.innerHTML=(d.bpm_candidates||[]).map(c=>'<span class="chip">'+c+' BPM</span>').join("");
sEl.textContent="Готово: "+f.name;}catch(e){sEl.textContent="Ошибка: "+e.message;}}
document.getElementById("run").onclick=run;fEl.onchange=run;
</script></body></html>"""

def estimate_key(y, sr):
    yh, _ = librosa.effects.hpss(y)
    vec = librosa.feature.chroma_cqt(y=yh, sr=sr).mean(axis=1)
    if np.linalg.norm(vec) == 0:
        return "Cm", "D#", 0.0
    vec = (vec - vec.mean()) / (vec.std() + 1e-8)
    best_key, best_score = "Cm", -1.0
    for r in range(12):
        rot = np.roll(vec, -r)
        maj = float(np.corrcoef(rot, MAJOR_PROFILE)[0, 1])
        if not np.isnan(maj) and maj > best_score:
            best_score, best_key = maj, NOTE_NAMES[r]
        mn = float(np.corrcoef(rot, MINOR_PROFILE)[0, 1])
        if not np.isnan(mn) and mn > best_score:
            best_score, best_key = mn, f"{NOTE_NAMES[r]}m"
    return best_key, RELATIVE_MAP.get(best_key, ""), round(max(0.0, min(1.0, (best_score + 0.3) / 1.1)), 2)

@app.get("/", response_class=HTMLResponse)
def index():
    return UI_HTML

@app.post("/analyze")
async def analyze_audio(file: UploadFile = File(...)):
    suffix = Path(file.filename or "audio.wav").suffix or ".wav"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(await file.read())
        tmp_path = Path(tmp.name)
    try:
        y, sr = librosa.load(tmp_path, sr=22050, mono=True, duration=120.0)
        if y.size < sr:
            raise HTTPException(status_code=400, detail="Слишком короткий файл")
        onset_env = librosa.onset.onset_strength(y=y, sr=sr)
        t_frames = librosa.feature.tempo(onset_envelope=onset_env, sr=sr, aggregate=None)
        tempo_med = float(np.median(t_frames))
        _, beat_frames = librosa.beat.beat_track(y=y, sr=sr, onset_envelope=onset_env)
        beat_times = librosa.frames_to_time(beat_frames, sr=sr)
        diffs = np.diff(beat_times)
        diffs = diffs[(diffs > 0.22) & (diffs < 1.35)]
        tempo_beat = float(60.0 / np.median(diffs)) if diffs.size >= 3 else tempo_med
        tempo = (tempo_med + tempo_beat) / 2.0 if abs(tempo_med - tempo_beat) <= 3.5 else tempo_med
        bpm = int(round(tempo))
        candidates = sorted({x for x in (round(bpm*0.5), round(bpm*2/3), bpm, round(bpm*1.5), bpm*2) if 50 <= x <= 210})
        key, rel, conf = estimate_key(y, sr)
        return {"bpm": bpm, "bpm_candidates": candidates, "key": key, "relative_key": rel, "key_confidence": conf}
    finally:
        tmp_path.unlink(missing_ok=True)