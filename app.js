const API_URL = [https://beat-lab-34.onrender.com/analyze](https://beat-lab-34.onrender.com/analyze)

const HISTORY_KEY = "beatlab_analyzer_history_v2";

const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];



const state = {

fileName: "",

bpm: 120,

candidates: [],

key: "—",

relativeKey: "",

confidence: 0,

hint: null,

source: "Auto",

audioUrl: "",

};



const els = {

file: document.getElementById("audio-file"),

status: document.getElementById("status"),

hint: document.getElementById("filename-hint"),

bpmMode: document.getElementById("bpm-mode"),

bpmInput: document.getElementById("bpm-input"),

candidates: document.getElementById("bpm-candidates"),

keyMain: document.getElementById("key-main"),

keyRel: document.getElementById("key-relative"),

keyConf: document.getElementById("key-conf"),

keyBar: document.getElementById("key-conf-bar"),

audio: document.getElementById("audio-preview"),

audioMeta: document.getElementById("audio-meta"),

exportTpl: document.getElementById("export-template"),

copyBtn: document.getElementById("copy-meta"),

historyList: document.getElementById("history-list"),

clearHistory: document.getElementById("clear-history"),

rollCanvas: document.getElementById("piano-roll"),

midiSummary: document.getElementById("midi-summary"),

};



function formatDuration(sec) {

const clean = Math.max(0, Math.floor(Number(sec) || 0));

return `${String(Math.floor(clean / 60)).padStart(2, "0")}:${String(clean % 60).padStart(2, "0")}`;

}



function parseFilenameHint(filename) {

const bpmMatch = filename.match(/\b(\d{2,3})\s*bpm\b/i);

const keyMatch = filename.match(/\b([A-G][#b]?)\s*(maj|min|minor|major|m)?\b/i);

const bpm = bpmMatch ? Number(bpmMatch[1]) : null;

let key = null;

if (keyMatch) {

const root = keyMatch[1].replace("b", "♭");

const mode = (keyMatch[2] || "").toLowerCase();

key = mode.startsWith("min") || mode === "m" ? `${root}m` : root;

}

return bpm || key ? { bpm, key } : null;

}



function transposeKey(keyStr, semitones) {

if (!keyStr || keyStr === "—") return keyStr;

const isMinor = keyStr.endsWith("m") && !keyStr.endsWith("dim");

const rawRoot = (isMinor ? keyStr.slice(0, -1) : keyStr).replace("♭", "b");

const flats = { Bb: "A#", Db: "C#", Eb: "D#", Gb: "F#", Ab: "G#" };

const idx = NOTES.indexOf(flats[rawRoot] || rawRoot);

if (idx === -1) return keyStr;

const next = NOTES[(idx + semitones + 120) % 12];

return isMinor ? `${next}m` : next;

}



function loadHistory() {

try {

return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");

} catch {

return [];

}

}



function saveHistoryItem() {

if (!state.fileName) return;

const items = loadHistory().filter((x) => x.fileName !== state.fileName);

items.unshift({

fileName: state.fileName,

bpm: state.bpm,

key: state.key,

relativeKey: state.relativeKey,

confidence: state.confidence,

candidates: state.candidates,

});

localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 8)));

renderHistory();

}



function renderHistory() {

if (!els.historyList) return;

const items = loadHistory();

els.historyList.innerHTML = "";

if (!items.length) {

els.historyList.innerHTML = `<li><span>Пока пусто</span><span>—</span></li>`;

return;

}

for (const item of items) {

const li = document.createElement("li");

li.innerHTML = `<span>${item.fileName}</span><strong>${item.bpm} BPM · ${item.key}</strong>`;

li.addEventListener("click", () => {

Object.assign(state, item, { source: "History" });

setBpm(item.bpm, false);

emitChange(li);

});

els.historyList.appendChild(li);

}

}



function emitChange(host) {

const tag = `${state.bpm} BPM · ${state.key}${state.relativeKey ? ` (Rel: ${state.relativeKey})` : ""}`;

if (els.exportTpl) els.exportTpl.value = tag;

host?.dispatchEvent(new CustomEvent("beatlab:analysis-change", { detail: { ...state, tag }, bubbles: true }));

}



function renderCandidates() {

if (!els.candidates) return;

els.candidates.innerHTML = "";

for (const cand of state.candidates) {

const btn = document.createElement("button");

btn.type = "button";

btn.className = "chip" + (Number(cand) === Number(state.bpm) ? " active" : "");

btn.textContent = String(cand);

btn.addEventListener("click", () => {

state.source = "Candidate";

setBpm(Number(cand));

});

els.candidates.appendChild(btn);

}

}



function renderHint() {

if (!els.hint) return;

els.hint.innerHTML = "";

if (!state.hint) {

els.hint.textContent = state.fileName ? "Подсказка в имени файла не найдена" : "Выбери луп или бит для анализа";

return;

}

const parts = [];

if (state.hint.bpm) parts.push(`${state.hint.bpm} BPM`);

if (state.hint.key) parts.push(state.hint.key);



const label = document.createElement("span");

label.textContent = `В имени файла: ${parts.join(" · ")}`;



const btn = document.createElement("button");

btn.type = "button";

btn.className = "btn small";

btn.textContent = "Применить";

btn.addEventListener("click", () => {

state.source = "Filename";

if (state.hint.key) state.key = state.hint.key;

if (state.hint.bpm) setBpm(state.hint.bpm);

else {

renderAll();

emitChange(btn);

}

saveHistoryItem();

});

els.hint.append(label, btn);

}



function renderAll() {

if (els.bpmMode) els.bpmMode.textContent = state.source;

if (els.bpmInput) els.bpmInput.value = String(state.bpm);

if (els.keyMain) els.keyMain.textContent = state.key || "—";



const pct = Math.max(0, Math.min(100, Math.round(Number(state.confidence || 0))));

if (els.keyConf) els.keyConf.textContent = `${pct}%`;

if (els.keyBar) els.keyBar.style.width = `${pct}%`;



if (els.keyRel) {

if (state.relativeKey) {

els.keyRel.textContent = `Rel: ${state.relativeKey}`;

els.keyRel.style.display = "";

} else {

els.keyRel.style.display = "none";

}

}



if (els.exportTpl) {

els.exportTpl.value = `${state.bpm} BPM · ${state.key}${state.relativeKey ? ` (Rel: ${state.relativeKey})` : ""}`;

}

if (els.midiSummary) els.midiSummary.style.display = "none";

if (els.rollCanvas) els.rollCanvas.style.display = "none";



renderCandidates();

renderHint();

}



function setBpm(nextBpm, shouldEmit = true) {

state.bpm = Math.max(45, Math.min(240, Math.round(Number(nextBpm) || 120)));

renderAll();

if (shouldEmit) emitChange(els.bpmInput);

}



async function analyzeFile(file) {

state.fileName = file.name;

state.hint = parseFilenameHint(file.name);

state.source = "Auto";



if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);

state.audioUrl = URL.createObjectURL(file);



if (els.audio) {

els.audio.style.display = "";

els.audio.src = state.audioUrl;

els.audio.load();

}

if (els.status) els.status.textContent = `Анализ: ${file.name}...`;



try {

const form = new FormData();

form.append("file", file);

const res = await fetch(API_URL, { method: "POST", body: form });

if (!res.ok) throw new Error(`HTTP ${res.status}`);

const data = await res.json();



state.candidates = Array.isArray(data.bpm_candidates) ? data.bpm_candidates : [];

state.key = data.key || "—";

state.relativeKey = data.relative_key || "";

state.confidence = data.confidence ?? Math.round((data.key_confidence ?? 0) * 100);

setBpm(data.bpm ?? state.bpm, false);



if (els.status) els.status.textContent = `Готово: ${file.name}`;

saveHistoryItem();

} catch (err) {

if (els.status) els.status.textContent = `Ошибка API: ${err.message}`;

}

emitChange(els.file);

}



els.audio?.addEventListener("loadedmetadata", () => {

if (els.audioMeta) els.audioMeta.textContent = formatDuration(els.audio.duration);

});



els.copyBtn?.addEventListener("click", async () => {

if (!els.exportTpl) return;

await navigator.clipboard?.writeText(els.exportTpl.value);

els.copyBtn.textContent = "Скопировано";

setTimeout(() => (els.copyBtn.textContent = "Копировать тег"), 1200);

});



document.querySelectorAll("[data-transpose]").forEach((btn) => {

btn.addEventListener("click", () => {

const delta = Number(btn.dataset.transpose);

state.key = transposeKey(state.key, delta);

if (state.relativeKey) state.relativeKey = transposeKey(state.relativeKey, delta);

state.source = "Manual";

renderAll();

emitChange(btn);

});

});



document.getElementById("bpm-half")?.addEventListener("click", () => { state.source = "Manual"; setBpm(state.bpm / 2); });

document.getElementById("bpm-minus")?.addEventListener("click", () => { state.source = "Manual"; setBpm(state.bpm - 1); });

document.getElementById("bpm-plus")?.addEventListener("click", () => { state.source = "Manual"; setBpm(state.bpm + 1); });

document.getElementById("bpm-dbl")?.addEventListener("click", () => { state.source = "Manual"; setBpm(state.bpm * 2); });

els.bpmInput?.addEventListener("change", () => { state.source = "Manual"; setBpm(els.bpmInput.value); });



els.keyRel?.addEventListener("click", () => {

if (!state.relativeKey) return;

[state.key, state.relativeKey] = [state.relativeKey, state.key];

state.source = "Relative";

renderAll();

emitChange(els.keyRel);

});



els.clearHistory?.addEventListener("click", () => {

localStorage.removeItem(HISTORY_KEY);

renderHistory();

});



els.file?.addEventListener("change", async () => {

const file = els.file.files?.[0];

if (!file) return;

try {

await analyzeFile(file);

} catch (err) {

if (els.status) els.status.textContent = `Ошибка: ${err.message}`;

} finally {

els.file.value = "";

}

});



renderHistory();

renderAll();
