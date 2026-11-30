/* Breathe — a free, minimal breathing tool. No accounts, no tracking. */
(() => {
'use strict';

/* ───────────── helpers ───────────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fmt = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const num = d => String(Math.round(d * 100) / 100);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ease = t => 0.5 - Math.cos(Math.PI * t) / 2;
const APP_VERSION = '1.2.1';  // the app's version; bump every release (native versionCode only when native code changes)
const REPO = 'JackLongman12/breathe';      // GitHub repo that publishes releases

// Local preferences only (stored on this device; nothing leaves it)
const store = {
  get(k, d) { try { const v = localStorage.getItem('breathe.' + k); return v ? Object.assign(Array.isArray(d) ? [] : {}, d, JSON.parse(v)) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('breathe.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
};
const S = store.get('settings', { sounds: true, voice: true, volume: 0.8 });
const WH = store.get('wh', { rounds: 3, breaths: 30, pace: 'medium', recovery: 15 });
const CUSTOM = store.get('custom', { in: 4, hold: 4, out: 6, rest: 0, min: 5 });
const PREFS = store.get('prefs', {});

const KIND = {
  in: { label: 'Breathe in', to: 1, color: 'var(--in)', short: 'In' },
  hold: { label: 'Hold', to: null, color: 'var(--hold)', short: 'Hold' },
  out: { label: 'Breathe out', to: 0.42, color: 'var(--out)', short: 'Out' },
  rest: { label: 'Hold empty', to: null, color: 'var(--rest)', short: 'Hold' },
  retain: { label: 'Hold', to: 0.32, color: 'var(--retain)', short: 'Hold' }
};

/* ───────────── sound (real recorded audio) ───────────── */
const Sound = {
  clips: {
    in: { src: 'audio/breath-in.mp3', dur: 6.45 },
    out: { src: 'audio/breath-out.mp3', dur: 4.5 },
    pin: { src: 'audio/pump-in.mp3', dur: 0.88 },
    pout: { src: 'audio/pump-out.mp3', dur: 0.68 },
    bell: { src: 'audio/bell.mp3', dur: 12.8 }
  },
  els: {}, fades: new Map(),
  init() {
    for (const [k, c] of Object.entries(this.clips)) {
      const a = new Audio(c.src); a.preload = 'auto'; a.preservesPitch = true; this.els[k] = a;
    }
  },
  unlocked: false,
  unlock() { // first user gesture: lets mobile browsers play audio later
    if (this.unlocked) return; this.unlocked = true;
    for (const a of Object.values(this.els)) { a.muted = true; a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => { a.muted = false; }); }
  },
  // Play a clip, time-stretched (pitch preserved) to fit `fit` seconds, faded out at `fit`.
  play(key, fit, vol = 1, stretch = true) {
    if (!S.sounds) return;
    const c = this.clips[key];
    let a = this.els[key];
    if (key === 'pin' || key === 'pout') a = a.cloneNode();
    this.cancelFade(a);
    a.pause();
    try { a.currentTime = 0; } catch { /* not loaded yet */ }
    let rate = 1;
    if (fit && stretch) rate = key === 'pin' || key === 'pout' ? clamp(c.dur / fit, 1, 2) : clamp(c.dur / fit, 0.5, 2);
    a.playbackRate = rate; a.preservesPitch = true;
    a.volume = clamp(S.volume * vol, 0, 1);
    a.play().catch(() => {});
    if (fit && c.dur / rate > fit + 0.05) this.fadeOut(a, Math.max(0, fit - 0.35), 0.35);
    this.current = a;
  },
  bell(vol = 1, maxLen) { this.play('bell', maxLen, vol, false); },
  fadeOut(a, after, len) {
    this.cancelFade(a);
    const t = setTimeout(() => {
      const v0 = a.volume, steps = 10; let i = 0;
      const iv = setInterval(() => { i++; a.volume = clamp(v0 * (1 - i / steps), 0, 1); if (i >= steps) { clearInterval(iv); a.pause(); this.fades.delete(a); } }, (len * 1000) / steps);
      this.fades.set(a, { iv });
    }, after * 1000);
    this.fades.set(a, { t });
  },
  cancelFade(a) { const f = this.fades.get(a); if (f) { clearTimeout(f.t); clearInterval(f.iv); this.fades.delete(a); } },
  stopAll() { for (const a of Object.values(this.els)) { this.cancelFade(a); a.pause(); } if (this.current) this.current.pause(); }
};

/* ───────────── voice ─────────────
 * Android app: the phone's native text-to-speech engine (Google TTS on most phones).
 * Browser: the best available Web Speech voice (Google / Natural voices preferred).
 */
const Cap = window.Capacitor;
const NATIVE = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
const TTS = NATIVE && Cap.Plugins && Cap.Plugins.TextToSpeech;
const KeepAwakePlugin = NATIVE && Cap.Plugins && Cap.Plugins.KeepAwake;

const Voice = {
  // list items: { id (unique), label, lang, idx (native voice index) | v (web voice) }
  list: [], auto: null,
  REGIONS: { us: 'US', gb: 'UK', au: 'Australian', in: 'Indian' },
  async init() {
    if (TTS) {
      try {
        const { voices } = await TTS.getSupportedVoices();
        this.list = this.nativeList(voices);
        this.auto = this.list.find(v => /^en-us/i.test(v.lang)) || this.list[0] || null;
      } catch { /* engine not ready */ }
      return;
    }
    if (!('speechSynthesis' in window)) return;
    const pick = () => {
      const seen = new Set();
      this.list = speechSynthesis.getVoices()
        .filter(v => /^en[-_](us|gb|au|in)/i.test(v.lang) && !seen.has(v.name) && seen.add(v.name))
        .map(v => ({ id: v.name, label: v.name.replace(/^(Microsoft|Google)\s+/, ''), lang: v.lang, v }));
      const score = x => (/google|natural|neural|premium|enhanced/i.test(x.id) ? 4 : 0) + (/en-us/i.test(x.lang) ? 2 : /en-gb/i.test(x.lang) ? 1 : 0);
      this.auto = [...this.list].sort((a, b) => score(b) - score(a))[0] || null;
    };
    pick(); speechSynthesis.onvoiceschanged = pick;
  },
  // Android engines (Google TTS) report many entries for the same voice: an offline "-local" and an
  // online "-network" copy, plus generic "en-US-language" aliases. Keep one entry per real voice.
  nativeList(voices) {
    const byKey = new Map();
    voices.forEach((v, idx) => {
      const uri = String(v.voiceURI || '');
      const m = uri.match(/^en-(us|gb|au|in)-x-([a-z0-9]+)(?:#[^-]*)?-(local|network)$/i);
      if (!m) return;
      const key = `${m[1]}-${m[2]}`.toLowerCase(), local = m[3].toLowerCase() === 'local';
      const prev = byKey.get(key);
      if (!prev || (local && !prev.local)) byKey.set(key, { id: uri, region: m[1].toLowerCase(), lang: v.lang, idx, local });
    });
    let out = [...byKey.values()];
    if (!out.length) { // a non-Google engine: fall back to the English voices it reports, de-duplicated
      const seen = new Set();
      out = voices.map((v, idx) => ({ id: v.voiceURI, lang: v.lang, idx, region: (String(v.lang).split(/[-_]/)[1] || '').toLowerCase() }))
        .filter(v => /^en/i.test(v.lang) && v.id && !seen.has(v.id) && seen.add(v.id));
    }
    const order = ['us', 'gb', 'au', 'in'];
    const rank = r => { const i = order.indexOf(r); return i < 0 ? 99 : i; };
    out.sort((a, b) => rank(a.region) - rank(b.region) || a.id.localeCompare(b.id));
    const count = {};
    return out.map(v => {
      count[v.region] = (count[v.region] || 0) + 1;
      return { ...v, label: `${this.REGIONS[v.region] || v.lang} · Voice ${count[v.region]}${v.local === false ? ' (online)' : ''}` };
    });
  },
  chosen() { return this.list.find(v => v.id === S.voiceName) || this.auto; },
  say(text) {
    if (!S.voice || !text) return;
    const v = this.chosen();
    if (TTS) {
      TTS.stop().catch(() => {});
      TTS.speak({ text, lang: v ? v.lang : 'en-US', voice: v ? v.idx : undefined, rate: 0.92, pitch: 1, volume: clamp(S.volume, 0.2, 1), category: 'playback' }).catch(() => {});
      return;
    }
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (v) { u.voice = v.v; u.lang = v.lang; }
    u.rate = 0.92; u.pitch = 1; u.volume = clamp(S.volume, 0.2, 1);
    speechSynthesis.speak(u);
  },
  stop() { if (TTS) TTS.stop().catch(() => {}); else if ('speechSynthesis' in window) speechSynthesis.cancel(); }
};

/* ───────────── keep the screen on during sessions ───────────── */
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (KeepAwakePlugin) return on ? KeepAwakePlugin.keepAwake() : KeepAwakePlugin.allowSleep();
    if (on && 'wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
    else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { /* not supported */ }
}
document.addEventListener('visibilitychange', () => { if (Runner.active && document.visibilityState === 'visible') keepAwake(true); });

/* ───────────── sheet ───────────── */
const sheetWrap = $('#sheetWrap'), sheet = $('#sheet');
// While a sheet is open the page behind it is locked, so only the sheet scrolls.
function openSheet(html, bind) { sheet.innerHTML = html; sheetWrap.hidden = false; sheet.scrollTop = 0; document.documentElement.classList.add('locked'); bind && bind(sheet); }
function closeSheet() { sheetWrap.hidden = true; sheet.innerHTML = ''; document.documentElement.classList.remove('locked'); }
sheetWrap.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });

// Swipe down to dismiss: drag the sheet when it is scrolled to the top (or from its handle).
(() => {
  let startY = 0, startT = 0, dy = 0, dragging = false, tracking = false;
  const backdrop = $('.sheet-backdrop', sheetWrap);
  const set = (y, anim) => {
    sheet.style.transition = anim ? 'transform .22s ease' : 'none';
    sheet.style.transform = y ? `translateY(${y}px)` : '';
    backdrop.style.transition = anim ? 'opacity .22s ease' : 'none';
    backdrop.style.opacity = y ? String(Math.max(0, 1 - y / (sheet.offsetHeight || 1))) : '';
  };
  sheet.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || e.target.closest('input[type=range], select')) return;
    tracking = sheet.scrollTop <= 0 || e.touches[0].clientY - sheet.getBoundingClientRect().top < 36;
    dragging = false; dy = 0; startY = e.touches[0].clientY; startT = Date.now();
  }, { passive: true });
  sheet.addEventListener('touchmove', e => {
    if (!tracking) return;
    dy = e.touches[0].clientY - startY;
    if (!dragging && dy > 6) dragging = true;
    if (!dragging) return;
    if (dy < 0) { set(0); return; }
    e.preventDefault();
    set(dy);
  }, { passive: false });
  const end = () => {
    if (!dragging) { tracking = false; return; }
    const fast = dy / Math.max(1, Date.now() - startT) > 0.6;
    if (dy > 110 || (fast && dy > 40)) {
      set(sheet.offsetHeight, true);
      setTimeout(() => { closeSheet(); set(0); }, 220);
    } else set(0, true);
    dragging = tracking = false;
  };
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
})();

function segHTML(key, opts, val) {
  return `<div class="seg" data-key="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(v) === String(val) ? 'active' : ''}">${l}</button>`).join('')}</div>`;
}
function bindSeg(root, onPick) {
  $$('.seg', root).forEach(seg => seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $$('button', seg).forEach(x => x.classList.toggle('active', x === b));
    onPick(seg.dataset.key, b.dataset.v);
  }));
}
const DURATIONS = [[1, '1m'], [3, '3m'], [5, '5m'], [10, '10m'], [15, '15m'], [20, '20m'], [0, '∞']];

/* ───────────── library ───────────── */
// Patterns are grouped into labelled sections; the chips filter to a single section.
const CAT_INFO = {
  calm: 'Settle stress and anxiety',
  sleep: 'Wind down for bed',
  focus: 'Stay steady and sharp',
  energy: 'Wake up and energise',
  pranayama: 'Classic yogic breathing',
  health: 'Everyday breathing skills',
  experimental: 'Rhythms built on φ, Fibonacci, π and primes',
  custom: 'Set your own timing'
};
const CAT_COLOR = { calm: '#8fb0c4', sleep: '#a9a0c8', focus: '#c4b48f', energy: '#c99a7a', pranayama: '#b9a0b4', health: '#93b89e', experimental: '#bdb7a3', custom: '#8b9099' };
const WIMHOF_TILE = { id: 'wimhof', name: 'Wim Hof Method', sub: 'Guided rounds + full guide', cat: 'energy' };
const CUSTOM_TILE = { id: 'custom', name: 'Custom pattern', sub: 'Your own in · hold · out', cat: 'custom' };

let curCat = 'all';
function tilesFor(cat) {
  if (cat === 'custom') return [CUSTOM_TILE];
  const list = PATTERNS.filter(p => p.cat === cat);
  return cat === 'energy' ? [WIMHOF_TILE, ...list] : list;
}
function renderLibrary() {
  const cats = [...CATEGORIES, { id: 'custom', name: 'Custom' }];
  $('#cats').innerHTML = cats.map(c => `<button class="chip ${c.id === curCat ? 'active' : ''}" data-cat="${c.id}">${c.name}</button>`).join('');
  const shown = cats.filter(c => c.id !== 'all' && (curCat === 'all' || c.id === curCat));
  $('#patternList').innerHTML = shown.map(c => `
    <section class="group" style="--c:${CAT_COLOR[c.id]}">
      <div class="group-head"><h2>${c.name}</h2><span>${CAT_INFO[c.id] || ''}</span></div>
      <div class="grid">${tilesFor(c.id).map(p => `
        <button class="tile${p.id === 'custom' ? ' custom' : ''}${p.id === 'wimhof' ? ' featured' : ''}" data-id="${p.id}">
          <span class="t-name">${esc(p.name)}</span>
          <span class="t-sub">${esc(p.sub)}</span>
        </button>`).join('')}</div>
    </section>`).join('');
}
$('#cats').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  curCat = b.dataset.cat; renderLibrary(); window.scrollTo({ top: 0 });
});
$('#patternList').addEventListener('click', e => {
  const b = e.target.closest('.tile'); if (!b) return;
  Sound.unlock();
  const id = b.dataset.id;
  if (id === 'custom') openCustom();
  else if (id === 'wimhof') openWimHof();
  else openPattern(PATTERNS.find(p => p.id === id));
});

function phaseChips(phases) {
  return `<div class="phase-row">${phases.map(ph => `<span class="ph" style="--k:${KIND[ph.k].color}">${esc(ph.label || KIND[ph.k].short)} ${num(ph.d)}s</span>`).join('')}</div>`;
}
const cycleLen = phases => phases.reduce((a, p) => a + p.d, 0);

function openPattern(p) {
  const pref = PREFS[p.id] || { min: p.min, tempo: 1 };
  const isStatic = !p.cycle;
  const many = isStatic && p.phases.length > 8;
  const phaseBlock = () => {
    if (!isStatic) return `<p class="cycle-note" style="text-align:left">This rhythm changes as you go. First breaths:</p>${phaseChips([0, 1, 2].flatMap(i => p.cycle(i)).slice(0, 8))}`;
    const ph = getCycle(p, 0, pref.tempo);
    return many ? `<p>${esc(p.sub)}</p>` : phaseChips(ph);
  };
  const paceNote = () => { const c = cycleLen(getCycle(p, 0, pref.tempo)); return `${pref.tempo === 1 ? 'Standard pace' : (pref.tempo > 1 ? 'Slower' : 'Faster') + ` ×${num(pref.tempo)}`} · ${num(Math.round(600 / c) / 10)} breaths/min`; };

  openSheet(`
    <h3>${esc(p.name)}</h3><div class="sub">${esc(p.sub)}</div>
    <p>${esc(p.desc)}</p>
    <div id="phaseBlock">${phaseBlock()}</div>
    ${p.how.length ? `<h4>How to</h4><ol>${p.how.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
    ${p.benefits.length ? `<h4>Good for</h4><p>${p.benefits.map(esc).join(' · ')}</p>` : ''}
    ${p.caution ? `<div class="caution">⚠ ${esc(p.caution)}</div>` : ''}
    <h4>Session</h4>
    <div class="field"><span>Duration</span>${segHTML('min', DURATIONS, pref.min)}</div>
    ${isStatic && !many ? `<div class="field" style="display:block"><div style="display:flex;justify-content:space-between"><span>Pace</span><span class="muted" id="paceNote" style="margin:0">${paceNote()}</span></div>
      <input type="range" id="tempo" min="0.5" max="2" step="0.05" value="${pref.tempo}" aria-label="Pace"></div>` : ''}
    <button class="btn primary big" id="go">Start</button>`, root => {
    bindSeg(root, (k, v) => { pref.min = +v; });
    const t = $('#tempo', root);
    if (t) t.addEventListener('input', () => { pref.tempo = +t.value; $('#paceNote', root).textContent = paceNote(); $('#phaseBlock', root).innerHTML = phaseBlock(); });
    $('#go', root).addEventListener('click', () => { PREFS[p.id] = pref; store.set('prefs', PREFS); closeSheet(); startPattern(p, pref.min, pref.tempo); });
  });
}

function openCustom() {
  const c = CUSTOM;
  const note = () => { const len = (+c.in || 0) + (+c.hold || 0) + (+c.out || 0) + (+c.rest || 0); return len > 0 ? `${num(len)} s per breath · ${num(Math.round(600 / len) / 10)} breaths/min` : 'Set at least one phase'; };
  openSheet(`
    <h3>Custom pattern</h3><div class="sub">Seconds for each phase. Use 0 to skip a phase.</div>
    <div class="custom-grid">
      ${[['in', 'Inhale'], ['hold', 'Hold'], ['out', 'Exhale'], ['rest', 'Hold empty']].map(([k, l]) => `<label>${l}<input type="number" min="0" max="60" step="0.5" inputmode="decimal" data-k="${k}" value="${c[k]}"></label>`).join('')}
    </div>
    <p class="cycle-note" id="cNote">${note()}</p>
    <div class="field"><span>Duration</span>${segHTML('min', DURATIONS, c.min)}</div>
    <button class="btn primary big" id="go">Start</button>`, root => {
    $$('input', root).forEach(i => i.addEventListener('input', () => { c[i.dataset.k] = clamp(+i.value || 0, 0, 60); $('#cNote', root).textContent = note(); }));
    bindSeg(root, (k, v) => { c.min = +v; });
    $('#go', root).addEventListener('click', () => {
      if (!(c.in > 0) || !(c.out > 0)) { $('#cNote', root).textContent = 'Inhale and exhale need at least 1 second.'; return; }
      store.set('custom', c); closeSheet(); startPattern(customPattern(c), c.min, 1);
    });
  });
}

/* ───────────── settings ───────────── */
$('#openSettings').addEventListener('click', () => {
  Sound.unlock();
  const sw = (k, label, hint) => `<div class="field"><span>${label}${hint ? `<br><small class="muted">${hint}</small>` : ''}</span><label class="switch"><input type="checkbox" data-k="${k}" ${S[k] ? 'checked' : ''}><span></span></label></div>`;
  openSheet(`
    <h3>Settings</h3><div class="sub">Saved on this device only.</div>
    ${sw('sounds', 'Breath sounds', 'Recorded inhale, exhale & singing bowl')}
    ${sw('voice', 'Voice guidance', NATIVE ? 'Uses your phone’s text-to-speech (Google TTS)' : 'Spoken cues from your device')}
    ${Voice.list.length ? `<div class="field"><span>Voice</span><select id="voiceSel" aria-label="Voice">
      <option value="">Auto${Voice.auto ? ` (${esc(Voice.auto.label)})` : ''}</option>
      ${Voice.list.map(v => `<option value="${esc(v.id)}" ${v.id === S.voiceName ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select></div>` : ''}
    <div class="field" style="display:block"><span>Volume</span><input type="range" id="vol" min="0" max="1" step="0.05" value="${S.volume}" aria-label="Volume"></div>
    <div class="field"><span>Test</span><span><button class="btn ghost" id="tIn">Inhale</button> <button class="btn ghost" id="tOut">Exhale</button> <button class="btn ghost" id="tBell">Bell</button></span></div>
    ${NATIVE ? `<div class="field"><span>Version ${APP_VERSION}<br><small class="muted" id="updNote">Checked every time the app opens</small></span><button class="btn ghost" id="updCheck">Check now</button></div>` : ''}
    <p class="muted" style="margin-top:16px">Free and open. No account, no ads, no tracking. Recordings come from Wikimedia Commons and are in the public domain.</p>`, root => {
    const uc = $('#updCheck', root);
    if (uc) uc.onclick = async () => { $('#updNote', root).textContent = 'Checking…'; const r = await Updater.check(); $('#updNote', root).textContent = r === 'ready' ? 'Update downloaded, tap Restart' : r === 'native' ? 'Update available, tap Update' : r === 'latest' ? 'You have the latest version' : r === 'skip' ? 'Already checking…' : 'Could not reach GitHub'; };
    $$('input[type=checkbox]', root).forEach(i => i.addEventListener('change', () => { S[i.dataset.k] = i.checked; store.set('settings', S); }));
    $('#vol', root).addEventListener('input', e => { S.volume = +e.target.value; store.set('settings', S); });
    const vs = $('#voiceSel', root);
    if (vs) vs.addEventListener('change', () => { S.voiceName = vs.value; store.set('settings', S); Voice.say('Breathe in slowly'); });
    $('#tIn', root).onclick = () => Sound.play('in', 4);
    $('#tOut', root).onclick = () => Sound.play('out', 6);
    $('#tBell', root).onclick = () => { Sound.bell(0.8, 4); Voice.say('Breathe in'); };
  });
});

/* ───────────── session runner ─────────────
 * Sessions are generators that yield "steps". The runner animates each step and sends
 * back the seconds spent in it (used for Wim Hof hold times).
 * step: { kind, label, note, d (sec | null = open), to (orb scale), count: 'down'|'up'|'none',
 *         big, sound(), say, info, action, cyc: {phases, i} }
 */
const el = { session: $('#session'), stage: $('#stage'), orb: $('#orb'), phase: $('#sPhase'), count: $('#sCount'), note: $('#sNote'),
  info: $('#sInfo'), time: $('#sTime'), title: $('#sTitle'), pause: $('#sPause'), action: $('#sAction'), segs: $('#ringSegs'),
  prog: $('#ringProg'), dot: $('#ringDot'), summary: $('#summary') };
const C = 2 * Math.PI * 140;

const Runner = {
  active: false,
  start(title, gen, meta) {
    Sound.unlock(); keepAwake(true);
    Object.assign(this, { gen, meta, active: true, paused: false, elapsed: 0, step: null, scale: 0.45, from: 0.45, last: performance.now(), drawnPhases: null, clock: null });
    el.title.textContent = title; el.summary.hidden = true; el.session.hidden = false; el.pause.textContent = 'Pause';
    document.body.style.overflow = 'hidden';
    this.next();
    cancelAnimationFrame(this.raf); clearInterval(this.iv);
    const loop = () => { this.tick(); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
    this.iv = setInterval(() => this.tick(), 200); // keeps time when the tab is in the background
  },
  next(result) {
    const r = this.gen.next(result);
    if (r.done) return this.finish(true);
    this.begin(r.value);
  },
  begin(st) {
    this.step = st; this.stepEl = 0; this.from = this.scale; this.lastSec = -1;
    const k = KIND[st.kind] || KIND.rest;
    el.session.style.setProperty('--k', k.color);
    el.phase.textContent = st.label || k.label;
    el.note.textContent = st.note || '';
    if (st.info != null) el.info.textContent = st.info;
    el.action.hidden = !st.action; el.action.textContent = st.action || '';
    el.stage.classList.toggle('spin', st.d == null);
    if (st.sound) st.sound();
    if (st.say) Voice.say(st.say);
    if (navigator.vibrate && st.d >= 1.5) try { navigator.vibrate(st.kind === 'hold' || st.kind === 'rest' ? [20, 60, 20] : 25); } catch { }
    // ring
    if (st.cyc) {
      if (this.drawnPhases !== st.cyc.phases) this.drawSegs(st.cyc.phases);
      el.prog.style.display = 'none'; el.dot.style.display = '';
    } else {
      this.drawnPhases = null; el.segs.innerHTML = '';
      el.prog.style.display = ''; el.dot.style.display = 'none';
      el.prog.style.strokeDasharray = st.d == null ? `${C * 0.18} ${C}` : `${C} ${C}`;
    }
    this.render();
  },
  drawSegs(phases) {
    this.drawnPhases = phases;
    const total = cycleLen(phases); let acc = 0, out = '';
    for (const ph of phases) {
      const len = (ph.d / total) * C, gap = len > 10 ? 3 : 0;
      out += `<circle class="ring-seg" cx="150" cy="150" r="140" stroke="${KIND[ph.k].color}" stroke-dasharray="${Math.max(0.5, len - gap)} ${C}" stroke-dashoffset="${-acc}"/>`;
      acc += len;
    }
    el.segs.innerHTML = out;
  },
  tick() {
    const now = performance.now(), dt = Math.min((now - this.last) / 1000, 2); this.last = now;
    if (!this.active || this.paused || !this.step) return;
    this.elapsed += dt; this.stepEl += dt;
    const st = this.step;
    if (st.d != null && this.stepEl >= st.d) return this.next(this.stepEl);
    if (st.count === 'up' && st.kind === 'retain') { // gentle spoken milestones during long holds
      const s = Math.floor(this.stepEl);
      if (s !== this.lastSec && s > 0 && s % 30 === 0) Voice.say(s % 60 === 0 ? `${s / 60} minute${s > 60 ? 's' : ''}` : `${Math.floor(s / 60) ? Math.floor(s / 60) + ' minute ' : ''}30`);
      this.lastSec = s;
    }
    this.render();
  },
  render() {
    const st = this.step; if (!st) return;
    const p = st.d ? clamp(this.stepEl / st.d, 0, 1) : 0;
    if (st.to != null) this.scale = this.from + (st.to - this.from) * (st.d ? ease(p) : 1);
    el.orb.style.transform = `scale(${this.scale.toFixed(4)})`;
    el.count.textContent = st.big != null ? st.big
      : st.count === 'up' ? fmt(this.stepEl)
      : st.count === 'down' && st.d ? (st.d - this.stepEl > 60 ? fmt(st.d - this.stepEl) : Math.ceil(st.d - this.stepEl - 1e-6))
      : '';
    if (st.cyc) {
      const ph = st.cyc.phases, total = cycleLen(ph);
      let before = 0; for (let i = 0; i < st.cyc.i; i++) before += ph[i].d;
      const a = ((before + this.stepEl) / total) * Math.PI * 2;
      el.dot.setAttribute('cx', 150 + 140 * Math.cos(a)); el.dot.setAttribute('cy', 150 + 140 * Math.sin(a));
    } else if (st.d != null) {
      el.prog.style.strokeDashoffset = C * (1 - p);
    } else el.prog.style.strokeDashoffset = 0;
    const c = this.clock;
    el.time.textContent = c && c.total ? fmt(Math.max(0, c.total - (this.elapsed - c.base))) : fmt(this.elapsed);
  },
  togglePause() {
    if (!this.active) return;
    this.paused = !this.paused;
    el.pause.textContent = this.paused ? 'Resume' : 'Pause';
    if (this.paused) { Sound.stopAll(); Voice.stop(); el.phase.textContent = 'Paused'; el.note.textContent = ''; }
    else { const st = this.step; el.phase.textContent = st.label || KIND[st.kind].label; el.note.textContent = st.note || ''; }
  },
  doAction() { if (this.active && this.step && this.step.action && !this.paused) this.next(this.stepEl); },
  finish(completed) {
    this.active = false; cancelAnimationFrame(this.raf); clearInterval(this.iv);
    Sound.stopAll(); Voice.stop(); keepAwake(false);
    if (completed) { Sound.bell(0.9); Voice.say('Well done.'); }
    const m = this.meta; m.sec = this.elapsed - (this.clock ? this.clock.base : 0);
    const html = m.summary && m.summary(m, completed);
    if (html) { el.summary.innerHTML = html; el.summary.hidden = false; $('#sumDone', el.summary).onclick = () => this.close(); const again = $('#sumAgain', el.summary); if (again) again.onclick = m.again; }
    else this.close();
  },
  stop() { if (this.active) { try { this.gen.return(); } catch { } this.finish(false); } else this.close(); },
  close() { this.active = false; Sound.stopAll(); Voice.stop(); el.session.hidden = true; document.body.style.overflow = ''; }
};
el.pause.addEventListener('click', () => Runner.togglePause());
el.action.addEventListener('click', () => Runner.doAction());
el.stage.addEventListener('click', () => Runner.doAction());
$('#sClose').addEventListener('click', () => Runner.stop());
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!el.session.hidden) Runner.stop(); else if (!sheetWrap.hidden) closeSheet(); }
  if (e.code === 'Space' && !el.session.hidden && Runner.active) { e.preventDefault(); Runner.step && Runner.step.action ? Runner.doAction() : Runner.togglePause(); }
});

/* ───────────── pattern sessions ───────────── */
function phaseSound(ph) {
  if (ph.k === 'in' || ph.k === 'out') {
    if (ph.d < 1.5) return () => Sound.play(ph.k === 'in' ? 'pin' : 'pout', ph.d);
    return () => Sound.play(ph.k, ph.d);
  }
  if (ph.to != null) return null;            // "Breathe naturally" rest
  return () => Sound.bell(0.28, Math.min(ph.d, 3));
}

function* patternGen(p, minutes, tempo, meta) {
  yield { kind: 'rest', label: 'Get ready', d: 3, to: 0.45, count: 'down', info: 'Sit comfortably and relax your shoulders', say: S.voice ? 'Get ready' : null };
  const total = minutes ? minutes * 60 : 0;
  Runner.clock = { base: Runner.elapsed, total };
  meta.cycles = 0;
  for (let i = 0; ; i++) {
    const phases = getCycle(p, i, tempo);
    for (let j = 0; j < phases.length; j++) {
      const ph = phases[j], k = KIND[ph.k];
      yield {
        kind: ph.k, label: ph.label || k.label, note: ph.note || '', d: ph.d,
        to: ph.to != null ? ph.to : k.to, count: ph.big ? 'none' : 'down', big: ph.big,
        sound: phaseSound(ph),
        say: !ph.quiet && i < 2 && ph.d >= 2 ? (ph.label || k.label) : null, // voice for the first breaths only, then let the sounds guide
        info: total ? `Breath ${i + 1}` : `Breath ${i + 1} · open-ended`,
        cyc: { phases, i: j }
      };
    }
    meta.cycles++;
    if (total && Runner.elapsed - Runner.clock.base >= total) break;
  }
}

function startPattern(p, minutes, tempo) {
  const meta = {
    summary: (m, completed) => {
      if (m.sec < 15) return null;
      const bpm = m.cycles ? m.cycles / (m.sec / 60) : 0;
      return `<h2>${completed ? 'Session complete' : 'Session ended'}</h2><p class="muted">${esc(p.name)}</p>
        <div class="stats-row"><div class="stat"><b>${fmt(m.sec)}</b><span>time</span></div><div class="stat"><b>${m.cycles}</b><span>breaths</span></div><div class="stat"><b>${bpm ? num(Math.round(bpm * 10) / 10) : '–'}</b><span>breaths / min</span></div></div>
        <div style="display:flex;gap:12px"><button class="btn ghost" id="sumAgain">Again</button><button class="btn primary" id="sumDone">Done</button></div>`;
    },
    again: () => startPattern(p, minutes, tempo)
  };
  Runner.start(p.name, patternGen(p, minutes, tempo, meta), meta);
}

/* ───────────── Wim Hof ───────────── */
const PACE = { slow: [2.1, 1.7], medium: [1.6, 1.3], fast: [1.15, 0.95] };
// Wim Hof opens as a sheet: session settings on top, the complete guide below.
function openWimHof() {
  openSheet($('#whTpl').innerHTML, root => {
    const render = () => {
      $$('.stepper', root).forEach(s => { $('output', s).textContent = WH[s.dataset.key] + (s.dataset.unit || ''); });
      $$('.seg button', root).forEach(b => b.classList.toggle('active', b.dataset.v === WH.pace));
    };
    $$('.stepper', root).forEach(s => {
      const [minus, plus] = $$('button', s);
      const step = d => { WH[s.dataset.key] = clamp(WH[s.dataset.key] + d * +s.dataset.step, +s.dataset.min, +s.dataset.max); store.set('wh', WH); render(); };
      minus.onclick = () => step(-1); plus.onclick = () => step(1);
    });
    bindSeg(root, (k, v) => { WH[k] = v; store.set('wh', WH); });
    $('#whStart', root).onclick = () => { closeSheet(); startWimHof(); };
    render();
  });
}

function* whGen(cfg, meta) {
  const [tin, tout] = PACE[cfg.pace];
  meta.holds = [];
  yield { kind: 'rest', label: 'Get comfortable', d: 6, to: 0.45, count: 'down', info: `${cfg.rounds} rounds · ${cfg.breaths} breaths each`,
    say: `Sit or lie down and relax. We'll do ${cfg.rounds} rounds of ${cfg.breaths} power breaths. Fully in, and let go.` };
  for (let r = 1; r <= cfg.rounds; r++) {
    meta.round = r;
    yield { kind: 'rest', label: `Round ${r}`, d: 2.5, to: 0.45, count: 'none', big: `${r}/${cfg.rounds}`, info: 'Fully in through the belly and chest… let go', say: r === 1 ? null : `Round ${r}` };
    for (let b = 1; b <= cfg.breaths; b++) {
      const info = `Round ${r} of ${cfg.rounds} · power breaths`;
      const left = cfg.breaths - b;
      yield { kind: 'in', label: 'Fully in', d: tin, to: 1, count: 'none', big: String(b), info, sound: () => Sound.play('pin', tin),
        say: left === 4 ? 'Five more' : left === 0 ? 'Last one. Fully in' : null };
      yield { kind: 'out', label: 'Let go', d: tout, to: 0.5, count: 'none', big: String(b), info, sound: () => Sound.play('pout', tout) };
    }
    yield { kind: 'out', label: 'Let it go', d: 2.5, to: 0.32, count: 'none', big: '', info: 'Exhale to a relaxed point, then hold', say: 'And let it all go. Hold.', sound: () => Sound.play('out', 2.5) };
    const t = yield { kind: 'retain', label: 'Hold', d: null, to: 0.32, count: 'up', info: 'Relax completely. Tap when you need to breathe.', action: 'Breathe in', sound: () => Sound.bell(0.5, 6) };
    meta.holds.push(Math.round(t));
    yield { kind: 'in', label: 'Recovery breath', d: 2.5, to: 1, count: 'none', big: '', info: 'Breathe in fully…', say: 'Breathe in fully, and hold', sound: () => Sound.play('in', 2.5) };
    yield { kind: 'hold', label: 'Hold', d: cfg.recovery, to: 1, count: 'down', info: `Hold for ${cfg.recovery} seconds. Feel the pressure rise gently.`, sound: () => Sound.bell(0.3, 3) };
    yield { kind: 'out', label: 'Let go', d: 3, to: 0.45, count: 'none', big: '', info: r < cfg.rounds ? 'Next round begins' : 'Final round complete', say: 'And let go.', sound: () => Sound.play('out', 3) };
  }
  yield { kind: 'rest', label: 'Breathe normally', d: 8, to: 0.62, count: 'down', info: 'Notice how you feel', say: 'Breathe normally and notice how you feel.' };
}

function startWimHof() {
  const cfg = { ...WH };
  const meta = {
    summary: (m, completed) => {
      if (!m.holds.length) return null;
      const max = Math.max(...m.holds), avg = m.holds.reduce((a, b) => a + b, 0) / m.holds.length;
      return `<h2>${completed ? 'Session complete' : 'Session ended'}</h2><p class="muted">Your breath holds</p>
        <div class="bars">${m.holds.map((h, i) => `<div class="bar"><b>${fmt(h)}</b><i style="height:${Math.max(6, (h / max) * 110)}px"></i>R${i + 1}</div>`).join('')}</div>
        <div class="stats-row"><div class="stat"><b>${fmt(max)}</b><span>longest</span></div><div class="stat"><b>${fmt(avg)}</b><span>average</span></div><div class="stat"><b>${fmt(m.sec)}</b><span>total time</span></div></div>
        <div style="display:flex;gap:12px"><button class="btn ghost" id="sumAgain">Again</button><button class="btn primary" id="sumDone">Done</button></div>`;
    },
    again: () => startWimHof()
  };
  Runner.start('Wim Hof breathing', whGen(cfg, meta), meta);
}

/* ───────────── in-app updates (Android app) ─────────────
 * On every open the app reads update.json from the latest GitHub release (nothing about the
 * user is sent) and updates itself:
 *  • Most releases only change the app's web files: these download in the background, are
 *    checked against a SHA-256 hash, and take effect the next time the app opens. No APK.
 *  • Releases that need new native code: the APK downloads inside the app and Android's
 *    installer opens (Android always asks for one tap to install a sideloaded update).
 */
const UpdaterNative = NATIVE && Cap.Plugins && Cap.Plugins.Updater;
const Updater = {
  manifest: `https://github.com/${REPO}/releases/latest/download/update.json`,
  newer(a, b) { const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); } return false; },
  busy: false,
  async check() {
    if (!UpdaterNative || this.busy) return 'skip';
    this.busy = true;
    try {
      const info = await UpdaterNative.info();
      const m = JSON.parse((await UpdaterNative.fetchText({ url: this.manifest })).text);
      if (m.apk && m.minNativeCode > info.versionCode && m.apk.versionCode > info.versionCode) { this.showNative(m); return 'native'; }
      if (m.bundle && this.newer(m.version, APP_VERSION) && m.version !== info.bad) {
        if (info.pending !== m.version) await UpdaterNative.applyBundle({ url: m.bundle.url, version: m.version, sha256: m.bundle.sha256 });
        this.showReady(m.version);
        return 'ready';
      }
      return 'latest';
    } catch { return 'error'; } finally { this.busy = false; }
  },
  banner(html) {
    let b = $('#updBanner');
    if (!b) { b = document.createElement('div'); b.id = 'updBanner'; b.className = 'upd-banner'; document.body.appendChild(b); }
    b.innerHTML = html + '<button class="icon-btn" data-dismiss aria-label="Dismiss">✕</button>';
    $('[data-dismiss]', b).onclick = () => b.remove();
    return b;
  },
  showReady(ver) {
    const b = this.banner(`<span><b>Breathe ${esc(ver)} is ready</b><br><small>It will be used next time you open the app.</small></span>
      <button class="btn primary" data-go>Restart</button>`);
    $('[data-go]', b).onclick = () => { if (!Runner.active) UpdaterNative.reloadNow().catch(() => {}); };
  },
  showNative(m) {
    const b = this.banner(`<span><b>Breathe ${esc(m.apk.versionName || m.version)} available</b><br><small id="updMsg">This update installs a new version of the app.</small></span>
      <button class="btn primary" data-go>Update</button>`);
    const go = $('[data-go]', b), msg = $('#updMsg', b);
    go.onclick = async () => {
      go.disabled = true; go.textContent = '0%';
      const sub = await UpdaterNative.addListener('progress', e => { go.textContent = e.pct + '%'; });
      try {
        const r = await UpdaterNative.installApk({ url: m.apk.url, sha256: m.apk.sha256 });
        if (r.status === 'permission') msg.textContent = 'Allow Breathe to install updates, then tap Update again.';
        else msg.textContent = 'Confirm the update on the next screen.';
      } catch { msg.textContent = 'Download failed. Check your connection and try again.'; }
      sub.remove(); go.disabled = false; go.textContent = 'Update';
    };
  }
};

/* ───────────── init ───────────── */
Sound.init(); Voice.init();
// Tell the updater this version started fine (otherwise it rolls back), then check for updates
// every time the app is opened or brought back to the foreground (never mid-session).
if (UpdaterNative) UpdaterNative.ready({ version: APP_VERSION }).catch(() => {});
const autoCheck = async () => { if ((await Updater.check()) === 'error') setTimeout(() => Updater.check(), 15000); }; // retry once if the network wasn't ready
autoCheck();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !Runner.active) autoCheck(); });
renderLibrary();
if (!NATIVE && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
