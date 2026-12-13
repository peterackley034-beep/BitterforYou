"use strict";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const PHRASE_CATS = [
  { id: "all", label: "အားလုံး" }, { id: "medical", label: "ဆေးရုံ/ရောဂါများ" },
  { id: "police", label: "ရဲ/လုံခြုံရေး" }, { id: "greeting", label: "နှုတ်ဆက်" },
  { id: "food", label: "စားသောက်" }, { id: "travel", label: "ခရီးသွား/ဈေး" }
];
const VOCAB_CATS = [
  { id: "all", label: "အားလုံး" }, { id: "verb", label: "ကြိယာ" },
  { id: "adj", label: "နာမဝိသေသန" }, { id: "noun", label: "နာမ်" }, { id: "time", label: "အချိန်/ကိန်းဂဏန်း" }
];
const TABS = ["phrases", "vocab", "alphabet", "translate", "quiz"];

const state = { phraseCat: "all", vocabCat: "all", alphaMode: "cons", quiz: null, shown: { phrases: [], vocab: [] } };

/* ---------- Speech ---------- */
async function speak(text) {
  const target = (text || "").trim();
  if (!target) return;
  const tts = window.Capacitor?.Plugins?.TextToSpeech;
  try {
    if (tts) { await tts.stop().catch(() => {}); await tts.speak({ text: target, lang: "th-TH", rate: 0.95 }); return; }
  } catch (e) { /* fall through to browser TTS */ }
  if ("speechSynthesis" in window) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(target);
    u.lang = "th-TH"; u.rate = 0.95;
    speechSynthesis.speak(u);
  }
}

/* ---------- Shared helpers ---------- */
function renderChips(id, list, active, onPick) {
  const box = $(id);
  box.innerHTML = "";
  list.forEach((item) => {
    const b = document.createElement("button");
    b.className = "chip" + (item.id === active ? " active" : "");
    b.textContent = item.label;
    b.onclick = () => onPick(item.id);
    box.appendChild(b);
  });
}
const matches = (item, q) => !q || [item.t, item.p, item.m].some((v) => v.toLowerCase().includes(q));
const speakCard = (item, i) => `
  <div class="card">
    ${item.g ? `<span class="badge">${esc(item.g.toUpperCase())}</span>` : ""}
    <div class="thai-line">${esc(item.t)}</div>
    <div class="pron-line">🗣️ ${esc(item.p)}</div>
    <div class="meaning-line">${esc(item.m)}</div>
    <button class="btn" data-speak="${i}">🔊 နားထောင်</button>
  </div>`;

function bindSpeak(boxId, key) {
  $(boxId).onclick = (e) => {
    const btn = e.target.closest("[data-speak]");
    if (btn) speak(state.shown[key][btn.dataset.speak].t);
  };
}

/* ---------- Tabs ---------- */
function openTab(tab) {
  TABS.forEach((t) => {
    $("tab-" + t).hidden = t !== tab;
  });
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  if (tab === "quiz" && !state.quiz) nextQuiz();
  window.scrollTo(0, 0);
}

/* ---------- Phrases ---------- */
function renderPhrases() {
  renderChips("phrase-cats", PHRASE_CATS, state.phraseCat, (id) => { state.phraseCat = id; renderPhrases(); });
  const q = $("phrase-search").value.toLowerCase().trim();
  const list = phrases.filter((p) => (state.phraseCat === "all" || p.cat === state.phraseCat) && matches(p, q));
  state.shown.phrases = list;
  $("phrase-list").innerHTML = list.map(speakCard).join("") || `<div class="card">ကိုက်ညီသော စာကြောင်း မတွေ့ပါ။</div>`;
}

/* ---------- Vocab ---------- */
function renderVocab() {
  renderChips("vocab-cats", VOCAB_CATS, state.vocabCat, (id) => { state.vocabCat = id; renderVocab(); });
  const q = $("vocab-search").value.toLowerCase().trim();
  const list = vocabBank.filter((v) => (state.vocabCat === "all" || v.g === state.vocabCat) && matches(v, q));
  state.shown.vocab = list;
  $("vocab-count").textContent = `ပြသထားသော ဝေါဟာရ: ${list.length} လုံး`;
  $("vocab-list").innerHTML = list.map(speakCard).join("") || `<div class="card">ဝေါဟာရ မတွေ့ပါ။</div>`;
}

/* ---------- Alphabet ---------- */
function renderAlphabet(mode = state.alphaMode) {
  state.alphaMode = mode;
  $("sub-cons").classList.toggle("active", mode === "cons");
  $("sub-vowels").classList.toggle("active", mode === "vowels");
  const arr = mode === "cons" ? consonants : vowels;
  $("alphabet-list").innerHTML = arr.map((x, i) => `
    <div class="letter-card" data-i="${i}">
      <div class="letter-big">${esc(x.c)}</div>
      <div class="letter-pron">${esc(x.p)}</div>
      <div class="letter-mean">${esc(x.m)}</div>
    </div>`).join("");
}

/* ---------- Translate ---------- */
async function runTranslate() {
  const text = $("trans-input").value.trim();
  if (!text) return;
  const [sl, tl] = $("trans-dir").value.split("-");
  $("trans-output").hidden = false;
  $("tr-thai").textContent = "ဘာသာပြန်နေပါသည်...";
  $("tr-pron").textContent = $("tr-meaning").textContent = "";
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status);
    const json = await res.json();
    const out = (json[0] || []).map((x) => x[0]).join("");
    $("tr-thai").textContent = tl === "th" ? out : text;
    $("tr-meaning").textContent = tl === "my" ? out : text;
    $("tr-pron").textContent = "ထိုင်းအသံ နားထောင်ရန် ခလုတ်ကို နှိပ်ပါ";
  } catch (e) {
    const found = [...phrases, ...vocabBank].find((x) => x.m.includes(text) || x.t.includes(text));
    $("tr-thai").textContent = found ? found.t : "အင်တာနက် လိုအပ်ပါသည်";
    $("tr-pron").textContent = found ? "🗣️ " + found.p : "";
    $("tr-meaning").textContent = found ? found.m : "စာရင်းထဲတွင် တိုက်ရိုက်မတွေ့ပါ။";
  }
}

/* ---------- Quiz ---------- */
function nextQuiz() {
  const pool = [...vocabBank, ...phrases];
  const ans = pool[Math.floor(Math.random() * pool.length)];
  state.quiz = ans;
  $("quiz-q").textContent = ans.t;
  $("quiz-p").textContent = "🗣️ " + ans.p;
  $("quiz-res").textContent = "";
  const opts = [ans];
  let guard = 0;
  while (opts.length < 3 && guard++ < 200) {
    const r = pool[Math.floor(Math.random() * pool.length)];
    if (!opts.some((o) => o.m === r.m)) opts.push(r);
  }
  opts.sort(() => Math.random() - 0.5);
  const box = $("quiz-opts");
  box.innerHTML = "";
  opts.forEach((o) => {
    const btn = document.createElement("button");
    btn.className = "quiz-opt";
    btn.textContent = o.m;
    btn.onclick = () => {
      const ok = o.m === ans.m;
      btn.classList.add(ok ? "ok" : "bad");
      $("quiz-res").style.color = ok ? "#15803d" : "#b91c1c";
      $("quiz-res").textContent = ok ? "✅ မှန်ပါတယ်!" : "❌ မှားပါတယ် — အဖြေမှန်: " + ans.m;
    };
    box.appendChild(btn);
  });
}

/* ---------- Init ---------- */
document.querySelectorAll(".nav-btn").forEach((b) => (b.onclick = () => openTab(b.dataset.tab)));
document.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => renderAlphabet(b.dataset.mode)));
$("alphabet-list").onclick = (e) => {
  const c = e.target.closest("[data-i]");
  if (c) speak((state.alphaMode === "cons" ? consonants : vowels)[c.dataset.i].c);
};
$("phrase-search").oninput = renderPhrases;
$("vocab-search").oninput = renderVocab;
$("trans-btn").onclick = runTranslate;
$("tr-speak").onclick = () => speak($("tr-thai").textContent);
$("quiz-speak").onclick = () => speak(state.quiz?.t);
$("quiz-next").onclick = nextQuiz;
bindSpeak("phrase-list", "phrases");
bindSpeak("vocab-list", "vocab");
renderPhrases(); renderVocab(); renderAlphabet("cons");
