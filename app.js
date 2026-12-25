/* ============================================================
   Sille's Cookbook — app
   Plain JavaScript, no build step. Works on GitHub Pages.
   ============================================================ */
(() => {
"use strict";

/* ---------------- tiny helpers ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now().toString(36) + Math.random().toString(36).slice(2));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const local = {
  get(k, d) { try { const v = localStorage.getItem("cb_" + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("cb_" + k, JSON.stringify(v)); } catch {} }
};
function hideLoading() { const ld = document.getElementById("loading"); if (ld && !ld.dataset.hiding) { ld.dataset.hiding = "1"; ld.style.opacity = 0; ld.style.pointerEvents = "none"; setTimeout(() => ld.remove(), 500); } clearTimeout(window.__bootTimer); }
let toastTimer;
function toastUndo(msg, onUndo) {
  const t = $("#toast"); t.innerHTML = ""; t.append(msg + " ");
  const b = document.createElement("button"); b.className = "toast-undo"; b.textContent = "Undo";
  b.onclick = async () => { t.classList.remove("show"); await onUndo(); }; t.append(b); t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 6000);
}
function toast(msg, ms = 2400) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), ms);
}
function hexToRgb(h) { h = h.replace("#", ""); if (h.length === 3) h = h.split("").map((c) => c + c).join(""); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mix(a, b, t) { const A = hexToRgb(a), B = hexToRgb(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join(""); }
function lum(h) { const [r, g, b] = hexToRgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
function timeAgo(iso) {
  const d = new Date(iso); const s = (Date.now() - d) / 1000;
  if (s < 60) return "just now"; if (s < 3600) return Math.floor(s / 60) + " min ago";
  if (s < 86400) return Math.floor(s / 3600) + " h ago"; if (s < 86400 * 7) return Math.floor(s / 86400) + " d ago";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
const fmtTime = (sec) => { sec = Math.max(0, Math.round(sec)); const m = Math.floor(sec / 60), s = sec % 60; return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`; };

/* ---------------- quantities ---------------- */
const UNI = { "½": .5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": .25, "¾": .75, "⅛": .125, "⅜": .375, "⅝": .625, "⅞": .875, "⅕": .2 };
function parseNum(s) {
  s = String(s).trim().replace(",", ".");
  for (const [k, v] of Object.entries(UNI)) if (s.includes(k)) { const w = s.replace(k, "").trim(); return (w ? parseFloat(w) : 0) + v; }
  let m;
  if ((m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/))) return +m[1] + m[2] / m[3];
  if ((m = s.match(/^(\d+)\/(\d+)$/))) return m[1] / m[2];
  if (/^\d*\.?\d+$/.test(s)) return parseFloat(s);
  return null;
}
function fmtNum(n) {
  if (n == null || isNaN(n)) return "";
  const whole = Math.floor(n + 1e-9), frac = n - whole;
  if (frac < 0.04) return String(whole);
  const fr = [[.125, "⅛"], [.25, "¼"], [1 / 3, "⅓"], [.5, "½"], [2 / 3, "⅔"], [.75, "¾"]];
  for (const [v, g] of fr) if (Math.abs(frac - v) < 0.04) return (whole || "") + g;
  if (frac > 0.96) return String(whole + 1);
  return String(Math.round(n * 100) / 100);
}
function scaleQty(q, f) {
  if (!q || f === 1) return q || "";
  const range = String(q).split(/\s*[-–]\s*/);
  if (range.length === 2) { const a = parseNum(range[0]), b = parseNum(range[1]); if (a != null && b != null) return fmtNum(a * f) + "–" + fmtNum(b * f); }
  const n = parseNum(q); return n == null ? q : fmtNum(n * f);
}
const UNITS = ["cups", "cup", "tbsp", "tsp", "tablespoons", "tablespoon", "teaspoons", "teaspoon", "g", "kg", "ml", "l", "oz", "lb", "lbs", "pinch", "pinches", "cloves", "clove", "slices", "slice", "cans", "can", "packs", "pack", "sticks", "stick", "handful", "dash", "bunch", "pieces", "piece", "pcs"];
function parseIngLine(line) {
  line = line.replace(/^[-•*\s]+/, "").trim(); if (!line) return null;
  const m = line.match(/^((?:\d+\s+)?\d+\/\d+|\d*[.,]?\d+(?:\s*[-–]\s*\d*[.,]?\d+)?\s*[½⅓⅔¼¾⅛]?|[½⅓⅔¼¾⅛])\s*(.*)$/);
  if (!m) return { qty: "", unit: "", name: line };
  let rest = m[2].trim(), unit = "";
  const u = rest.match(/^([a-zA-Z]+)\.?\s+(.*)$/);
  if (u && UNITS.includes(u[1].toLowerCase())) { unit = u[1]; rest = u[2]; }
  return { qty: m[1].trim(), unit, name: rest.replace(/^of\s+/i, "") };
}

/* ============================================================
   THEMES
   ============================================================ */
const THEMES = {
  winter:     { name: "Snowy Cocoa",      emoji: "❄️", kind: "snow",    c: { bg: "#f4f2f7", bg2: "#e2e9f4", paper: "#fffdfb", ink: "#3f3a48", soft: "#857d92", accent: "#a3b5dc", deep: "#7a8fbe", accentSoft: "#e5ecf8", chip: "#ecebf2" } },
  spring:     { name: "Cherry Blossom",   emoji: "🌸", kind: "petal",   c: { bg: "#fdf3f4", bg2: "#fbe0e7", paper: "#fffbfb", ink: "#4b3a3d", soft: "#94797f", accent: "#ea98aa", deep: "#c97085", accentSoft: "#fde4ea", chip: "#f8eaec" } },
  summer:     { name: "Lemon Picnic",     emoji: "🍋", kind: "sparkle", c: { bg: "#fffaeb", bg2: "#fdeebe", paper: "#fffdf6", ink: "#4a3f2e", soft: "#8f8066", accent: "#f0b84e", deep: "#cc932e", accentSoft: "#fff1c9", chip: "#f8f0dc" } },
  autumn:     { name: "Maple Café",       emoji: "🍁", kind: "leaf",    c: { bg: "#fbf2e7", bg2: "#f3dcc4", paper: "#fffaf4", ink: "#4a3a30", soft: "#917a6b", accent: "#da8d62", deep: "#b46c44", accentSoft: "#f9e3d3", chip: "#f3e8dc" } },
  strawberry: { name: "Strawberry Milk",  emoji: "🍓", kind: "heart",   c: { bg: "#fff5f5", bg2: "#ffdfe5", paper: "#fffbfb", ink: "#4d3a3e", soft: "#977a80", accent: "#f08ea2", deep: "#cf6b81", accentSoft: "#ffe3e9", chip: "#faeced" } },
  matcha:     { name: "Matcha Café",      emoji: "🍵", kind: "leaf",    c: { bg: "#f4f6ee", bg2: "#e1ead2", paper: "#fdfdf8", ink: "#3c4234", soft: "#7d8670", accent: "#98b17f", deep: "#77915f", accentSoft: "#e5eed9", chip: "#ecefe3" } },
  grandma:    { name: "Grandma's Recipe Box", emoji: "📜", kind: "gingham", c: { bg: "#f7f0e3", bg2: "#ebdabd", paper: "#fffaf0", ink: "#4a3b2d", soft: "#8e7a64", accent: "#c47e5d", deep: "#9f5f41", accentSoft: "#f2e0cf", chip: "#eee4d2" } }
};
const SEASON_OF_MONTH = ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"];

const SHAPES = {
  snow: (c) => `<g stroke="${c}" stroke-width="1.6" stroke-linecap="round" fill="none"><path d="M10 2v16M3 6l14 8M3 14l14-8"/><path d="M8 3l2 2 2-2M8 17l2-2 2 2"/></g>`,
  petal: (c) => `<g fill="${c}"><ellipse cx="10" cy="5" rx="3.2" ry="4.6"/><ellipse cx="10" cy="15" rx="3.2" ry="4.6"/><ellipse cx="5" cy="10" rx="4.6" ry="3.2"/><ellipse cx="15" cy="10" rx="4.6" ry="3.2"/><circle cx="10" cy="10" r="2.4" fill="#fff" opacity=".8"/></g>`,
  sparkle: (c) => `<path fill="${c}" d="M10 1c1 5 3 7 9 9-6 2-8 4-9 9-1-5-3-7-9-9 6-2 8-4 9-9z"/>`,
  leaf: (c) => `<g fill="${c}"><path d="M3 17C3 8 9 3 18 2c0 9-5 15-15 15z"/><path d="M3 17L13 7" stroke="#fff" stroke-opacity=".6" stroke-width="1.2"/></g>`,
  heart: (c) => `<path fill="${c}" d="M10 17s-7-4.4-7-9.2C3 5 5 3 7.3 3 8.8 3 9.6 4 10 5c.4-1 1.2-2 2.7-2C15 3 17 5 17 7.8 17 12.6 10 17 10 17z"/>`,
  star: (c) => `<path fill="${c}" d="M10 2l2.2 5.2 5.6.5-4.3 3.7 1.3 5.5L10 14l-4.8 2.9 1.3-5.5L2.2 7.7l5.6-.5z"/>`,
  gingham: () => ""
};
function patternURL(kind, color) {
  let svg;
  if (kind === "gingham") {
    svg = `<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40'><rect width='40' height='40' fill='none'/><rect width='20' height='40' fill='${color}' opacity='.18'/><rect width='40' height='20' fill='${color}' opacity='.18'/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }
  const s = SHAPES[kind] || SHAPES.sparkle;
  svg = `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><g opacity='.22'><g transform='translate(14 16) scale(.8)'>${s(color)}</g><g transform='translate(74 66) scale(.6) rotate(25 10 10)'>${s(color)}</g><circle cx='86' cy='22' r='1.6' fill='${color}'/><circle cx='30' cy='92' r='1.6' fill='${color}'/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function currentThemeKey() {
  const s = S.settings;
  if (s.themeMode === "manual" && THEMES[s.theme]) return s.theme;
  return SEASON_OF_MONTH[new Date().getMonth()];
}
function isNight() {
  const m = S.settings.dayMode || "auto";
  if (m === "day") return false; if (m === "night") return true;
  const h = new Date().getHours(); return h >= 19 || h < 6;
}
let appliedThemeSig = "";
function applyTheme(force) {
  const key = currentThemeKey(), night = isNight(), st = S.settings;
  const sig = [key, night, st.pattern, st.floaties].join("|");
  if (!force && sig === appliedThemeSig) return; appliedThemeSig = sig;
  const t = THEMES[key]; let c = { ...t.c };
  if (night) {
    c = { ...c, bg: mix(c.accent, "#1f1a27", .86), bg2: mix(c.accent, "#2c2436", .72), paper: mix(c.accent, "#2f2838", .85),
      ink: "#f4eaee", soft: "#bcaec4", chip: mix(c.accent, "#3d3448", .8), accentSoft: mix(c.accent, "#2f2838", .6) };
  }
  const r = document.documentElement.style;
  r.setProperty("--bg", c.bg); r.setProperty("--bg2", c.bg2); r.setProperty("--paper", c.paper);
  r.setProperty("--ink", c.ink); r.setProperty("--ink-soft", c.soft); r.setProperty("--accent", c.accent);
  r.setProperty("--accent-deep", c.deep); r.setProperty("--accent-soft", c.accentSoft); r.setProperty("--chip", c.chip);
  r.setProperty("--paper-line", night ? "rgba(255,255,255,.06)" : "rgba(160,120,100,.13)");
  const strength = { off: 0, subtle: .45, cozy: .9 }[st.pattern || "subtle"];
  r.setProperty("--pattern", patternURL(night ? "star" : t.kind, night ? "#ffffff" : c.deep));
  r.setProperty("--pattern-opacity", strength);
  $('meta[name="theme-color"]').setAttribute("content", c.bg);
  // floating bits
  const fl = $("#floaties"); fl.innerHTML = ""; fl.className = night ? "stars" : "";
  if (st.floaties !== false && t.kind !== "gingham" || (night && st.floaties !== false)) {
    const kind = night ? "star" : t.kind, n = night ? 16 : 12;
    const col = night ? "#fff6d8" : c.accent;
    for (let i = 0; i < n; i++) {
      const d = document.createElement("div"); d.className = "floaty";
      const size = 10 + Math.random() * 12;
      d.style.cssText = `left:${Math.random() * 100}%;width:${size}px;height:${size}px;--drift:${(Math.random() * 80 - 40).toFixed(0)}px;` +
        (night ? `top:${Math.random() * 100}%;animation-duration:${3 + Math.random() * 4}s;animation-delay:${-Math.random() * 5}s;`
               : `animation-duration:${16 + Math.random() * 16}s;animation-delay:${-Math.random() * 30}s;`);
      d.innerHTML = `<svg viewBox="0 0 20 20" width="100%" height="100%">${SHAPES[kind](col)}</svg>`;
      fl.appendChild(d);
    }
  }
}

/* ============================================================
   SOUNDS (made with WebAudio — no files needed)
   ============================================================ */
let AC;
function ac() { if (!AC) { const C = window.AudioContext || window.webkitAudioContext; if (C) AC = new C(); } if (AC && AC.state === "suspended") AC.resume(); return AC; }
function soundsOn() { return local.get("sounds", true); }
function noiseBuf(ctx, sec) { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
function burst(ctx, t, dur, freq, q, gain, type = "bandpass") {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf(ctx, dur + .05);
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + dur * .25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(ctx.destination); src.start(t); src.stop(t + dur + .05);
}
function playFlutter() {
  if (!soundsOn()) return; const ctx = ac(); if (!ctx) return; const t0 = ctx.currentTime + .02;
  let t = t0;
  for (let i = 0; i < 9; i++) { const d = .045 + Math.random() * .05; burst(ctx, t, d, 1800 + Math.random() * 2600, .8 + Math.random(), .22 * (1 - i / 11)); t += .05 + Math.random() * .05; }
  burst(ctx, t + .02, .22, 380, .7, .18, "lowpass");
}
function playSwish() {
  if (!soundsOn()) return; const ctx = ac(); if (!ctx) return; const t = ctx.currentTime + .01;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf(ctx, .7);
  const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 1.2; f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(3200, t + .55);
  const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t + .15); g.gain.exponentialRampToValueAtTime(.0001, t + .6);
  src.connect(f).connect(g).connect(ctx.destination); src.start(t); src.stop(t + .7);
}
function playChime() {
  const ctx = ac(); if (!ctx) return; let t = ctx.currentTime + .02;
  for (let r = 0; r < 3; r++) {
    [1046.5, 1318.5, 1568].forEach((fr, i) => {
      const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = fr;
      const g = ctx.createGain(); const s = t + i * .12;
      g.gain.setValueAtTime(.0001, s); g.gain.exponentialRampToValueAtTime(.18, s + .02); g.gain.exponentialRampToValueAtTime(.0001, s + .9);
      o.connect(g).connect(ctx.destination); o.start(s); o.stop(s + 1);
    });
    t += .9;
  }
}
function playPop() {
  if (!soundsOn()) return; const ctx = ac(); if (!ctx) return; const t = ctx.currentTime + .01;
  const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(500, t); o.frequency.exponentialRampToValueAtTime(900, t + .08);
  const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .15);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .2);
}

/* ============================================================
   STORAGE BACKENDS
   ============================================================ */
const nowISO = () => new Date().toISOString();

/* ---- Local (IndexedDB) — used with ?local or when no config ---- */
class LocalStore {
  constructor() { this.kind = "local"; this.urls = {}; }
  async init() {
    this.db = await new Promise((res, rej) => {
      const r = indexedDB.open("sille-cookbook", 1);
      r.onupgradeneeded = () => { const d = r.result; ["kv", "jars", "recipes", "notes", "media", "blobs"].forEach((n) => d.createObjectStore(n)); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    if (!(await this._all("jars")).length && !(await this._get("kv", "seeded"))) {
      const seed = [["Baking", "🧁", "#f7c5cf"], ["Cooking", "🍳", "#cfe3c4"], ["Breakfast", "🥞", "#f9dfa8"], ["Drinks", "🍵", "#c9dcf0"]];
      for (let i = 0; i < seed.length; i++) await this.saveJar({ name: seed[i][0], emoji: seed[i][1], color: seed[i][2], sort: i + 1 });
      await this._put("kv", "seeded", true);
    }
    return true;
  }
  _tx(store, mode = "readonly") { return this.db.transaction(store, mode).objectStore(store); }
  _req(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  _get(s, k) { return this._req(this._tx(s).get(k)); }
  _put(s, k, v) { return this._req(this._tx(s, "readwrite").put(v, k)); }
  _del(s, k) { return this._req(this._tx(s, "readwrite").delete(k)); }
  _all(s) { return this._req(this._tx(s).getAll()); }
  async getSettings() { return (await this._get("kv", "settings")) || {}; }
  async saveSettings(d) { await this._put("kv", "settings", d); }
  async listJars() { return (await this._all("jars")).sort((a, b) => (a.sort || 0) - (b.sort || 0)); }
  async saveJar(j) { j = { created_at: nowISO(), ...j, id: j.id || uid() }; await this._put("jars", j.id, j); return j; }
  async deleteJar(id) {
    for (const r of await this._all("recipes")) if (r.jar_id === id) { r.jar_id = null; await this._put("recipes", r.id, r); }
    await this._del("jars", id);
  }
  async listRecipes() { return (await this._all("recipes")).filter((r) => !r.deleted_at).sort((a, b) => b.updated_at.localeCompare(a.updated_at)); }
  async saveRecipe(r) { r = { created_at: nowISO(), ...r, id: r.id || uid(), updated_at: nowISO() }; await this._put("recipes", r.id, r); return r; }
  async setFavorite(id, fav) { const r = await this._get("recipes", id); if (r) { r.favorite = fav; await this._put("recipes", id, r); } }
  async _mark(store, id, val) { const x = await this._get(store, id); if (x) await this._put(store, id, { ...x, deleted_at: val }); }
  async deleteRecipe(id) { await this._mark("recipes", id, nowISO()); }
  async listTrash() {
    const recipes = (await this._all("recipes")).filter((r) => r.deleted_at);
    const live = new Set((await this._all("recipes")).filter((r) => !r.deleted_at).map((r) => r.id));
    const notes = (await this._all("notes")).filter((n) => n.deleted_at && live.has(n.recipe_id));
    const media = (await this._all("media")).filter((m) => m.deleted_at && live.has(m.recipe_id));
    return { recipes, notes, media };
  }
  async restore(kind, id) { await this._mark({ recipe: "recipes", note: "notes", media: "media" }[kind], id, null); }
  async purge(kind, id) {
    if (kind === "recipe") {
      const r = await this._get("recipes", id); if (r?.cover_path) await this.removeFile(r.cover_path);
      for (const m of (await this._all("media")).filter((m) => m.recipe_id === id)) { await this.removeFile(m.path); await this._del("media", m.id); }
      for (const n of (await this._all("notes")).filter((n) => n.recipe_id === id)) await this._del("notes", n.id);
      return this._del("recipes", id);
    }
    if (kind === "media") { const m = await this._get("media", id); if (m) await this.removeFile(m.path); return this._del("media", id); }
    return this._del("notes", id);
  }
  async listNotes(rid) { return (await this._all("notes")).filter((n) => n.recipe_id === rid && !n.deleted_at).sort((a, b) => a.created_at.localeCompare(b.created_at)); }
  async addNote(n) { n = { ...n, id: uid(), created_at: nowISO() }; await this._put("notes", n.id, n); return n; }
  async updateNote(id, patch) { const n = await this._get("notes", id); const u = { ...n, ...patch, updated_at: nowISO() }; await this._put("notes", id, u); return u; }
  async deleteNote(id) { await this._mark("notes", id, nowISO()); }
  async listMedia(rid) { return (await this._all("media")).filter((m) => m.recipe_id === rid && !m.deleted_at).sort((a, b) => a.created_at.localeCompare(b.created_at)); }
  async addMedia(rid, kind, blob, extra = {}) {
    const path = await this.uploadFile(blob, kind);
    const m = { id: uid(), recipe_id: rid, kind, path, caption: "", ...extra, created_at: nowISO() };
    await this._put("media", m.id, m); return m;
  }
  async updateMedia(id, patch) { const m = await this._get("media", id); if (m) await this._put("media", id, { ...m, ...patch }); }
  async deleteMedia(m) { await this._mark("media", m.id, nowISO()); }
  async uploadFile(blob, folder) { const p = `local:${folder}/${uid()}`; await this._put("blobs", p, blob); return p; }
  async removeFile(p) { if (p) await this._del("blobs", p); }
  async urlsFor(paths) {
    const out = {};
    for (const p of paths) { if (!p) continue; if (!this.urls[p]) { const b = await this._get("blobs", p); if (b) this.urls[p] = URL.createObjectURL(b); } out[p] = this.urls[p]; }
    return out;
  }
}

/* ---- Supabase ---- */
class SupaStore {
  constructor(cfg) { this.kind = "supabase"; this.cfg = cfg; this.urls = {}; this.bucket = cfg.bucket || "cookbook"; }
  async loadLib() {
    if (window.supabase) return;
    await new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js";
      s.onload = res; s.onerror = () => rej(new Error("Couldn't load Supabase. Are you online?"));
      document.head.appendChild(s);
    });
  }
  async init() {
    await this.loadLib();
    this.sb = window.supabase.createClient(this.cfg.supabaseUrl, this.cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    const { data } = await this.sb.auth.getSession(); this.session = data.session;
    return !!this.session;
  }
  ok(r) { if (r.error) throw r.error; return r.data; }
  async isMember() { return this.ok(await this.sb.rpc("cb_is_member")); }
  async join(code) { return this.ok(await this.sb.rpc("cb_join", { code })); }
  async signIn(email, password) { const r = await this.sb.auth.signInWithPassword({ email, password }); this.ok(r); this.session = r.data.session; }
  siteUrl() { return location.origin + location.pathname; }
  async signUp(email, password) {
    const r = await this.sb.auth.signUp({ email, password, options: { emailRedirectTo: this.siteUrl() } }); this.ok(r);
    this.session = r.data.session;
    const existing = !!r.data.user && Array.isArray(r.data.user.identities) && r.data.user.identities.length === 0;
    return { session: r.data.session, existing };
  }
  async resend(email) { this.ok(await this.sb.auth.resend({ type: "signup", email, options: { emailRedirectTo: this.siteUrl() } })); }
  async magic(email) { this.ok(await this.sb.auth.signInWithOtp({ email, options: { emailRedirectTo: this.siteUrl(), shouldCreateUser: false } })); }
  async setPassword(pw) { this.ok(await this.sb.auth.updateUser({ password: pw })); }
  async claim() { return this.ok(await this.sb.rpc("cb_claim")); }
  async getCode() { return this.ok(await this.sb.rpc("cb_get_code")); }
  async setCode(code) { return this.ok(await this.sb.rpc("cb_set_code", { new_code: code })); }
  async signOut() { await this.sb.auth.signOut(); }
  email() { return this.session?.user?.email || ""; }
  myId() { return this.session?.user?.id || ""; }
  async listProfiles() { return this.ok(await this.sb.from("cb_profiles").select("*")); }
  async saveProfile(name, emoji) { return this.ok(await this.sb.from("cb_profiles").upsert({ user_id: this.myId(), name, emoji, updated_at: nowISO() }).select().single()); }
  async getSettings() { const d = this.ok(await this.sb.from("cb_settings").select("data").eq("id", 1).maybeSingle()); return d?.data || {}; }
  async saveSettings(data) { this.ok(await this.sb.from("cb_settings").upsert({ id: 1, data, updated_at: nowISO() })); }
  async listJars() { return this.ok(await this.sb.from("cb_jars").select("*").order("sort").order("created_at")); }
  async saveJar(j) { const row = { ...j }; if (!row.id) delete row.id; return this.ok(await this.sb.from("cb_jars").upsert(row).select().single()); }
  async deleteJar(id) { const j = this.ok(await this.sb.from("cb_jars").select("image_path").eq("id", id).maybeSingle()); this.ok(await this.sb.from("cb_jars").delete().eq("id", id)); }
  async listRecipes() { return this.ok(await this.sb.from("cb_recipes").select("*").is("deleted_at", null).order("updated_at", { ascending: false })); }
  async saveRecipe(r) {
    const row = { ...r, updated_at: nowISO() }; if (!row.id) delete row.id;
    delete row.created_by;
    return this.ok(await this.sb.from("cb_recipes").upsert(row).select().single());
  }
  async setFavorite(id, fav) { this.ok(await this.sb.from("cb_recipes").update({ favorite: fav }).eq("id", id)); }
  async deleteRecipe(id) { this.ok(await this.sb.from("cb_recipes").update({ deleted_at: nowISO() }).eq("id", id)); }
  async listTrash() {
    const recipes = this.ok(await this.sb.from("cb_recipes").select("*").not("deleted_at", "is", null).order("deleted_at", { ascending: false }));
    const notes = this.ok(await this.sb.from("cb_notes").select("*, cb_recipes!inner(title, deleted_at)").not("deleted_at", "is", null).is("cb_recipes.deleted_at", null));
    const media = this.ok(await this.sb.from("cb_media").select("*, cb_recipes!inner(title, deleted_at)").not("deleted_at", "is", null).is("cb_recipes.deleted_at", null));
    return { recipes, notes, media };
  }
  async restore(kind, id) { this.ok(await this.sb.from({ recipe: "cb_recipes", note: "cb_notes", media: "cb_media" }[kind]).update({ deleted_at: null }).eq("id", id)); }
  async purge(kind, id) {
    if (kind === "recipe") {
      const media = this.ok(await this.sb.from("cb_media").select("path").eq("recipe_id", id));
      const r = this.ok(await this.sb.from("cb_recipes").select("cover_path").eq("id", id).maybeSingle());
      const paths = media.map((m) => m.path).concat(r?.cover_path ? [r.cover_path] : []);
      if (paths.length) await this.sb.storage.from(this.bucket).remove(paths);
      return this.ok(await this.sb.from("cb_recipes").delete().eq("id", id));
    }
    if (kind === "media") { const m = this.ok(await this.sb.from("cb_media").select("path").eq("id", id).maybeSingle()); if (m?.path) await this.removeFile(m.path); return this.ok(await this.sb.from("cb_media").delete().eq("id", id)); }
    return this.ok(await this.sb.from("cb_notes").delete().eq("id", id));
  }
  async listNotes(rid) { return this.ok(await this.sb.from("cb_notes").select("*").eq("recipe_id", rid).is("deleted_at", null).order("created_at")); }
  async addNote(n) { return this.ok(await this.sb.from("cb_notes").insert(n).select().single()); }
  async updateNote(id, patch) { return this.ok(await this.sb.from("cb_notes").update({ ...patch, updated_at: nowISO() }).eq("id", id).select().single()); }
  async deleteNote(id) { this.ok(await this.sb.from("cb_notes").update({ deleted_at: nowISO() }).eq("id", id)); }
  async listMedia(rid) { return this.ok(await this.sb.from("cb_media").select("*").eq("recipe_id", rid).is("deleted_at", null).order("created_at")); }
  async addMedia(rid, kind, blob, extra = {}) {
    const path = await this.uploadFile(blob, kind);
    return this.ok(await this.sb.from("cb_media").insert({ recipe_id: rid, kind, path, caption: "", ...extra }).select().single());
  }
  async updateMedia(id, patch) { this.ok(await this.sb.from("cb_media").update(patch).eq("id", id)); }
  async deleteMedia(m) { this.ok(await this.sb.from("cb_media").update({ deleted_at: nowISO() }).eq("id", m.id)); }
  async uploadFile(blob, folder) {
    const type = (blob.type || "application/octet-stream").split(";")[0];
    const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/wav": "wav" }[type] || "bin";
    const path = `${folder}/${uid()}.${ext}`;
    this.ok(await this.sb.storage.from(this.bucket).upload(path, blob, { contentType: type, upsert: false, cacheControl: "31536000" }));
    return path;
  }
  async removeFile(p) { if (p) await this.sb.storage.from(this.bucket).remove([p]); }
  async urlsFor(paths) {
    const need = [...new Set(paths.filter((p) => p && !(this.urls[p] && this.urls[p].exp > Date.now())))];
    if (need.length) {
      const r = await this.sb.storage.from(this.bucket).createSignedUrls(need, 60 * 60 * 12);
      (r.data || []).forEach((x) => { if (x.signedUrl) this.urls[x.path] = { url: x.signedUrl, exp: Date.now() + 1000 * 60 * 60 * 11 }; });
    }
    const out = {}; paths.forEach((p) => { if (p && this.urls[p]) out[p] = this.urls[p].url; }); return out;
  }
}

/* ============================================================
   STATE
   ============================================================ */
const DEFAULT_SETTINGS = {
  title: "Sille", subtitle: "a little book of recipes", greetName: "Sille",
  coverColor: "#d9828d", engraving: "deboss", emblem: "🍓", coverPhoto: null,
  bookmark: "#f3cf6f", gift: "#fff4ea",
  themeMode: "auto", theme: "strawberry", dayMode: "auto", pattern: "subtle", floaties: true
};
const S = {
  store: null, settings: { ...DEFAULT_SETTINGS }, jars: [], recipes: [], urls: {},
  filter: "all", q: "", cardServ: {}, viewServ: {}, checked: {}, flipped: new Set(),
  introPending: true, lastLoad: 0, pantry: new Set(), section: "all"
};
const COVER_COLORS = ["#d9828d", "#eab3b5", "#b94a58", "#e9a17a", "#f0d27e", "#efe3cf", "#9db59a", "#4f6b55", "#9fbfe0", "#3f4e73", "#b6a3d4", "#8a5f4f"];
const RIBBON_COLORS = ["#fff4ea", "#f3cf6f", "#f4a7b5", "#e0566b", "#a9cde8", "#b9d8a6", "#c9b3e6", "#ffffff", "#7b4b3a"];
const JAR_COLORS = ["#f7c5cf", "#f9dfa8", "#cfe3c4", "#c9dcf0", "#e3d3f3", "#ffd8bf", "#f4e6c8", "#d6eee9", "#f3b7a6"];
const EMBLEMS = ["🍓", "🧁", "🍰", "🥐", "🍒", "🍋", "🌸", "🍵", "🥕", "🍪", "🫖", "💕", "⭐", "🌙", "🐰", "🧸"];
const NOTE_COLORS = ["yellow", "pink", "mint", "blue", "lilac", "peach"];

let saveSettingsTimer;
function updateSettings(patch) {
  Object.assign(S.settings, patch);
  applyTheme(true);
  clearTimeout(saveSettingsTimer);
  saveSettingsTimer = setTimeout(async () => { try { await S.store.saveSettings(S.settings); } catch (e) { toast("Couldn't save settings 😢"); console.error(e); } }, 600);
}

async function loadAll() {
  const [settings, jars, recipes] = await Promise.all([S.store.getSettings(), S.store.listJars(), S.store.listRecipes()]);
  S.settings = { ...DEFAULT_SETTINGS, ...settings }; S.jars = jars; S.recipes = recipes;
  await loadPeople();
  await refreshUrls(); S.lastLoad = Date.now(); applyTheme(true);
}
async function refreshUrls(extra = []) {
  const paths = [S.settings.coverPhoto, ...S.jars.map((j) => j.image_path), ...S.recipes.map((r) => r.cover_path), ...extra].filter(Boolean);
  try { Object.assign(S.urls, await S.store.urlsFor(paths)); } catch (e) { console.warn(e); }
}
async function loadPeople() {
  S.people = {};
  if (!S.store.listProfiles) return;
  try { (await S.store.listProfiles()).forEach((p) => (S.people[p.user_id] = p)); } catch (e) { console.warn(e); }
}
function byLine(uid) { const p = uid && S.people?.[uid]; return p ? `— ${p.name} ${p.emoji || ""}`.trim() : ""; }
const jarById = (id) => S.jars.find((j) => j.id === id);
const recipeById = (id) => S.recipes.find((r) => r.id === id);

/* ============================================================
   IMAGES + AUDIO capture
   ============================================================ */
async function compressImage(file, max = 1600, q = .85) {
  try {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch { bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); }); }
    const w = bmp.width, h = bmp.height, k = Math.min(1, max / Math.max(w, h));
    const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob((b) => res(b || file), "image/jpeg", q));
  } catch { return file; }
}
function pickFile(accept = "image/*", capture) {
  return new Promise((res) => {
    const i = document.createElement("input"); i.type = "file"; i.accept = accept; if (capture) i.capture = capture;
    i.onchange = () => res(i.files[0] || null); i.click();
  });
}
function pickAudioMime() {
  if (!window.MediaRecorder) return null;
  for (const m of ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"]) if (MediaRecorder.isTypeSupported?.(m)) return m;
  return "";
}

/* ============================================================
   SVG bits
   ============================================================ */
const ICON = {
  back: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>`,
  gear: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v2.4M12 19.1v2.4M4.6 4.6l1.7 1.7M17.7 17.7l1.7 1.7M2.5 12h2.4M19.1 12h2.4M4.6 19.4l1.7-1.7M17.7 6.3l1.7-1.7"/></svg>`,
  search: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>`,
  pencil: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>`,
  play: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1.5"/><rect x="13.5" y="5" width="4" height="14" rx="1.5"/></svg>`
};
const FLOURISH = `<svg class="cover-flourish" viewBox="0 0 120 14" fill="none"><path d="M2 7h40M78 7h40" stroke-width="1.6" stroke-linecap="round"/><path d="M50 7c3-5 7-5 10 0s7 5 10 0M60 7c-3 5-7 5-10 0" stroke-width="1.6" stroke-linecap="round"/></svg>`;
function bowSVG() {
  return `<svg viewBox="-75 -55 150 110">
    <defs><linearGradient id="bowShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient></defs>
    <g fill="currentColor">
      <path d="M-7 6 L-30 52 L-21 47 L-15 55 L4 9Z"/><path d="M7 6 L30 52 L21 47 L15 55 L-4 9Z"/>
      <path d="M-5 0 C-30 -42 -74 -30 -66 0 C-60 28 -26 17 -5 0Z"/><path d="M5 0 C30 -42 74 -30 66 0 C60 28 26 17 5 0Z"/>
    </g>
    <g fill="url(#bowShade)"><path d="M-7 6 L-30 52 L-21 47 L-15 55 L4 9Z"/><path d="M7 6 L30 52 L21 47 L15 55 L-4 9Z"/><path d="M-5 0 C-30 -42 -74 -30 -66 0 C-60 28 -26 17 -5 0Z"/><path d="M5 0 C30 -42 74 -30 66 0 C60 28 26 17 5 0Z"/></g>
    <path d="M-10 -1 C-28 -24 -54 -20 -52 -3 C-48 10 -28 8 -10 -1Z" fill="#000" opacity=".1"/>
    <path d="M10 -1 C28 -24 54 -20 52 -3 C48 10 28 8 10 -1Z" fill="#000" opacity=".1"/>
    <path d="M-60 -10 C-52 -28 -30 -26 -18 -12" stroke="#fff" stroke-opacity=".55" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <path d="M60 -10 C52 -28 30 -26 18 -12" stroke="#fff" stroke-opacity=".55" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <rect x="-12" y="-13" width="24" height="26" rx="9" fill="currentColor"/>
    <rect x="-12" y="-13" width="24" height="26" rx="9" fill="url(#bowShade)"/>
  </svg>`;
}
let jarSeq = 0;
function jarSVG({ color, img, emoji, special }) {
  const id = "jc" + (jarSeq++); const lid = mix(color, "#6b4f45", .35);
  const body = "M20 36 Q14 40 14 50 L14 100 Q14 111 25 111 L67 111 Q78 111 78 100 L78 50 Q78 40 72 36 Z";
  const fill = img
    ? `<image href="${esc(img)}" x="10" y="34" width="72" height="80" preserveAspectRatio="xMidYMid slice"/>`
    : `<path d="M10 64 Q24 56 36 64 T60 64 T86 62 L86 116 L10 116 Z" fill="${color}"/>
       <path d="M10 64 Q24 56 36 64 T60 64 T86 62" stroke="#fff" stroke-opacity=".5" stroke-width="2" fill="none"/>
       ${special === "all" ? `<circle cx="28" cy="96" r="7" fill="#f7c5cf"/><circle cx="46" cy="100" r="8" fill="#f9dfa8"/><circle cx="64" cy="95" r="7" fill="#cfe3c4"/><circle cx="38" cy="86" r="5" fill="#c9dcf0"/><circle cx="58" cy="84" r="5" fill="#e3d3f3"/>` : ""}
       ${emoji ? `<text x="46" y="104" text-anchor="middle" font-size="20">${esc(emoji)}</text>` : ""}`;
  return `<svg viewBox="0 0 92 116" aria-hidden="true">
    <defs><clipPath id="${id}"><path d="${body}"/></clipPath></defs>
    <path d="${body}" fill="rgba(255,255,255,.55)"/>
    <g clip-path="url(#${id})">${fill}</g>
    <path d="${body}" fill="none" stroke="rgba(120,95,90,.28)" stroke-width="2"/>
    <path d="M21 52 Q19 72 21 96" stroke="#fff" stroke-width="4" stroke-opacity=".65" stroke-linecap="round" fill="none"/>
    <rect x="22" y="28" width="48" height="10" rx="4" fill="rgba(255,255,255,.75)" stroke="rgba(120,95,90,.25)" stroke-width="1.5"/>
    <path d="M16 18 Q16 10 26 10 L66 10 Q76 10 76 18 L78 26 Q78 31 72 31 L20 31 Q14 31 14 26 Z" fill="${lid}"/>
    <path d="M14 26 Q20 33 26 26 Q32 33 38 26 Q44 33 50 26 Q56 33 62 26 Q68 33 74 26 L78 26 Q78 31 72 31 L20 31 Q14 31 14 26Z" fill="${mix(lid, "#000000", .12)}"/>
    <path d="M24 14 L68 14" stroke="#fff" stroke-opacity=".35" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`;
}

/* ============================================================
   ROUTER
   ============================================================ */
const app = () => $("#app");
function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
window.addEventListener("hashchange", route);
let currentView = "";
function route() {
  stopAudio();
  const h = location.hash || "#/";
  const m = h.match(/^#\/r\/([^/]+)(\/cook)?$/);
  closeCook(true);
  if (m) { renderRecipe(m[1]); if (m[2]) openCook(m[1]); return; }
  if (h.startsWith("#/book")) return renderBook();
  return renderCover();
}
function setView(name, html) {
  hideLoading();
  const a = app(); a.innerHTML = html; a.onclick = null; a.oninput = null; a.onchange = null;
  if (currentView !== name) { a.firstElementChild?.classList.add("view-enter"); }
  currentView = name; document.body.className = "on-" + name; window.scrollTo(0, 0);
}

/* ============================================================
   AUTH VIEWS
   ============================================================ */
const inviteCode = () => local.get("invite", "");
function friendlyAuthError(err) {
  const m = (err && err.message) || "";
  if (/rate limit/i.test(m)) return "Too many emails just now, please try again in a little while 🙈";
  if (/password.*(at least|short|characters)/i.test(m)) return "Password needs at least 6 characters";
  if (/invalid.*email/i.test(m)) return "That email doesn't look quite right";
  if (/network|fetch/i.test(m)) return "Can't reach the cookbook, check your internet 📶";
  return m || "Something went wrong 😢";
}
function renderAuth(msg = "", opts = {}) {
  currentView = "auth";
  hideLoading();
  const invited = !!inviteCode();
  app().innerHTML = `
  <div class="auth-wrap"><div class="auth-card view-enter">
    <div class="big-emoji">${invited ? "💌" : "📖"}</div>
    <h1>${esc(S.settings.title || "Sille")}'s Cookbook</h1>
    <div class="hand muted" style="font-size:1.4rem">${invited ? "you're invited! pick an email & password" : "welcome, cutie 🍓"}</div>
    <form id="auth-form">
      <label class="field"><span>Email</span><input type="email" name="email" autocomplete="email" required value="${esc(opts.email || "")}"></label>
      <label class="field"><span>Password</span>
        <div class="pw-wrap"><input type="password" name="password" minlength="6" autocomplete="current-password" required placeholder="at least 6 characters"><button type="button" class="pw-eye" aria-label="Show password">👁️</button></div></label>
      <button class="btn" type="submit">Let me in ✨</button>
    </form>
    <div class="auth-msg" id="auth-msg">${esc(msg)}</div>
    <div class="auth-switch muted">New here or returning, same button 💕<br><button id="forgot">Forgot password? Email me a sign-in link</button></div>
  </div></div>`;
  const form = $("#auth-form"), msgEl = $("#auth-msg");
  const say = (t) => { msgEl.textContent = t; };
  $(".pw-eye").onclick = () => { const i = form.password; i.type = i.type === "password" ? "text" : "password"; };
  $("#forgot").onclick = async () => {
    const email = form.email.value.trim(); if (!email) { say("Type your email first, then tap this again 💌"); form.email.focus(); return; }
    try { await S.store.magic(email); say("Sent! Open the email on this device and tap the link 💌"); } catch (e) { say(friendlyAuthError(e)); }
  };
  form.onsubmit = async (e) => {
    e.preventDefault(); const email = form.email.value.trim(), pw = form.password.value;
    const btn = form.querySelector("button[type=submit]"); btn.disabled = true; btn.textContent = "One sec…"; say("");
    const done = () => { btn.disabled = false; btn.textContent = "Let me in ✨"; };
    try {
      await S.store.signIn(email, pw); return afterLogin();
    } catch (err) {
      const m = err.message || "";
      if (/not confirmed/i.test(m)) { done(); return renderConfirm(email); }
      if (!/invalid login credentials/i.test(m)) { done(); return say(friendlyAuthError(err)); }
    }
    // no account with that email + password: try making one
    try {
      const r = await S.store.signUp(email, pw);
      if (r.session) return afterLogin();
      if (r.existing) { done(); return say("That email already has an account, but the password didn't match. Try again, or tap \"Forgot password\" below 💕"); }
      done(); return renderConfirm(email);
    } catch (err) { done(); say(friendlyAuthError(err)); }
  };
}
function renderConfirm(email) {
  currentView = "auth";
  hideLoading();
  app().innerHTML = `
  <div class="auth-wrap"><div class="auth-card view-enter">
    <div class="big-emoji">📬</div>
    <h1>One tiny step</h1>
    <p class="muted">We sent an email to <b>${esc(email)}</b>.<br>Tap the link inside it <b>on this device</b> and the cookbook opens by itself.</p>
    <div class="hand muted" style="font-size:1.3rem">(check spam too, just in case 🙈)</div>
    <div class="auth-msg" id="auth-msg"></div>
    <div class="auth-switch"><button id="resend">Send it again</button> · <button id="back">Back</button></div>
  </div></div>`;
  $("#back").onclick = () => renderAuth("", { email });
  $("#resend").onclick = async () => { try { await S.store.resend(email); $("#auth-msg").textContent = "Sent again 💌"; } catch (e) { $("#auth-msg").textContent = friendlyAuthError(e); } };
}
function renderJoin(msg = "") {
  currentView = "join";
  hideLoading();
  app().innerHTML = `
  <div class="auth-wrap"><div class="auth-card view-enter">
    <div class="big-emoji">🗝️</div>
    <h1>Almost in!</h1>
    <div class="muted">This cookbook is private. Open the <b>invite link</b> you were sent, or type the book code here. You only do this once.</div>
    <form id="join-form">
      <label class="field"><span>Book code</span><input name="code" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" required></label>
      <button class="btn" type="submit">Unlock 🗝️</button>
    </form>
    <div class="auth-msg">${esc(msg)}</div>
    <div class="auth-switch muted">Signed in as ${esc(S.store.email())} · <button id="so">Use another account</button></div>
  </div></div>`;
  $("#so").onclick = async () => { await S.store.signOut(); renderAuth(); };
  $("#join-form").onsubmit = async (e) => {
    e.preventDefault(); const code = new FormData(e.target).get("code");
    try { if (await S.store.join(code)) { toast("Welcome to the cookbook 💕"); afterLogin(); } else renderJoin("Hmm, that code isn't right 🙈"); }
    catch (err) { renderJoin(friendlyAuthError(err)); }
  };
}
function renderName() {
  currentView = "auth";
  hideLoading();
  const EM = ["💕", "🍓", "🧁", "🌸", "🐰", "🧸", "⭐", "🍵", "🔥", "🍕", "👨‍🍳", "👩‍🍳"];
  let emoji = "💕";
  app().innerHTML = `
  <div class="auth-wrap"><div class="auth-card view-enter">
    <div class="big-emoji">✍️</div>
    <h1>What should we call you?</h1>
    <div class="muted">This little signature goes on your notes, voice memos and recipes.</div>
    <form id="name-form">
      <label class="field"><span>Your name</span><input name="name" maxlength="20" required autocomplete="given-name" placeholder="e.g. Sille"></label>
      <div class="field"><span>Your little emoji</span><div class="pick-grid">${EM.map((e) => `<button type="button" class="swatch sticker ${e === emoji ? "sel" : ""}" data-em="${e}">${e}</button>`).join("")}</div></div>
      <div class="hand muted" id="sig-prev" style="font-size:1.4rem;text-align:center;margin:4px 0 10px">— you 💕</div>
      <button class="btn" type="submit">That's me ✨</button>
    </form>
  </div></div>`;
  const f = $("#name-form"), prev = () => ($("#sig-prev").textContent = `— ${f.name.value.trim() || "you"} ${emoji}`);
  f.oninput = prev;
  f.onclick = (e) => { const b = e.target.closest("[data-em]"); if (!b) return; emoji = b.dataset.em; $$("[data-em]", f).forEach((x) => x.classList.toggle("sel", x === b)); prev(); };
  f.onsubmit = async (e) => {
    e.preventDefault(); const name = f.name.value.trim(); if (!name) return;
    try { const p = await S.store.saveProfile(name, emoji); S.people[p.user_id] = p; startApp(); }
    catch (err) { toast("Couldn't save 😢 " + (err.message || "")); }
  };
}
async function afterLogin() {
  try {
    if (S.store.kind === "supabase" && !(await S.store.isMember())) {
      const inv = inviteCode();
      if (inv && (await S.store.join(inv))) { local.set("invite", ""); toast("Welcome to the cookbook 💕"); }
      else if (!inv && (await S.store.claim().catch(() => false))) { toast("It's your cookbook now 📖💕"); }
      else return renderJoin(inv ? "That invite link has expired, ask for a new one 💌" : "");
    }
    local.set("invite", "");
    await loadAll();
    if (S.store.kind === "supabase" && !S.people[S.store.myId()]) return renderName();
    startApp();
  } catch (e) { console.error(e); renderAuth(friendlyAuthError(e)); }
}

/* ============================================================
   COVER + RIBBON INTRO
   ============================================================ */
function introMode() { return local.get("intro", "ribbon"); } // ribbon | cover | none
function coverHTML(opts = {}) {
  const s = S.settings, photo = s.coverPhoto && S.urls[s.coverPhoto];
  const dark = lum(s.coverColor) < .45;
  const ink = dark ? "rgba(0,0,0,.42)" : "rgba(80,40,40,.32)";
  return `
  <div class="book3d ${opts.cls || ""}" style="--cover:${esc(s.coverColor)};--ribbon:${esc(s.bookmark)};--gift:${esc(s.gift)}">
    <div class="pages"></div>
    <div class="inside"><div><div class="hand">for ${esc(s.greetName || s.title)}, with love</div><div style="font-size:2rem;margin-top:8px">💕</div></div></div>
    <div class="cover" ${opts.coverAttr || ""}>
      <div class="cover-face engrave-${esc(s.engraving)}" style="--engrave-ink:${ink};--engrave-line:${dark ? "rgba(0,0,0,.3)" : "rgba(80,40,40,.2)"}">
        <div class="cover-frame"></div>
        ${photo ? `<img class="cover-photo" src="${esc(photo)}" alt="">` : `<div class="cover-emblem">${esc(s.emblem)}</div>`}
        <div class="cover-title">${esc(s.title)}</div>
        <div class="cover-sub">${esc(s.subtitle)}</div>
        ${FLOURISH}
      </div>
      <div class="cover-back"></div>
      <div class="bookmark"></div>
    </div>
    ${opts.gift ? `<div class="gift" style="color:${esc(s.gift)}"><div class="band v" style="background:${esc(s.gift)}"></div><div class="band h" style="background:${esc(s.gift)}"></div><div class="bow wiggle" style="color:${esc(s.gift)}" role="button" aria-label="Untie the ribbon" tabindex="0">${bowSVG()}</div></div><div class="gift-tag">pull me ♡</div>` : ""}
  </div>`;
}
function renderCover() {
  const withGift = S.introPending && introMode() === "ribbon";
  setView("cover", `
  <section id="cover-view">
    <div class="cover-stage">
      ${coverHTML({ gift: withGift })}
      <div class="cover-hint">${withGift ? "a little gift for you… untie the bow 🎀" : "tap the book to open it"}</div>
      <div class="cover-actions">
        ${withGift ? `<button class="btn soft small" data-act="skip">Skip ›</button>` : `<button class="btn" data-act="open">Open the book ✨</button>`}
        <button class="icon-btn" data-act="edit-cover" aria-label="Edit cover">${ICON.pencil}</button>
      </div>
      ${withGift ? `<div class="intro-bar"><label class="switch"><input type="checkbox" id="intro-again" checked> Show this intro next time</label></div>` : ""}
    </div>
  </section>`);
  const book = $(".book3d");
  let opening = false;
  const openBook = async () => {
    if (opening) return; opening = true;
    $(".cover-hint").textContent = "";
    book.classList.add("open"); playFlutter();
    await sleep(1150); S.introPending = false; go("#/book");
  };
  app().onclick = (e) => {
    const a = e.target.closest("[data-act]")?.dataset.act;
    if (a === "skip") { S.introPending = false; return go("#/book"); }
    if (a === "open") return openBook();
    if (a === "edit-cover") return openSettings("cover");
    if (!withGift && e.target.closest(".cover")) return openBook();
  };
  const again = $("#intro-again");
  if (again) again.onchange = () => { local.set("intro", again.checked ? "ribbon" : "none"); toast(again.checked ? "The ribbon will be back next time 🎀" : "Okay! Opening straight to recipes next time"); };
  if (withGift) setupBow(openBook);
}
function setupBow(onOpen) {
  const gift = $(".gift"), bow = $(".bow"), tag = $(".gift-tag"), hint = $(".cover-hint");
  let sx = 0, sy = 0, dragging = false, moved = 0, taps = 0, done = false;
  const untie = async () => {
    if (done) return; done = true;
    bow.classList.remove("wiggle"); bow.style.transform = "translate(-50%,-50%) translate(40px, 160px) rotate(40deg) scale(.6)";
    gift.classList.add("untied"); tag?.classList.add("gone"); playSwish();
    if (navigator.vibrate) navigator.vibrate(20);
    hint.textContent = "✨"; await sleep(850); gift.remove(); tag?.remove(); onOpen();
  };
  bow.addEventListener("pointerdown", (e) => { if (done) return; ac(); dragging = true; moved = 0; sx = e.clientX; sy = e.clientY; bow.classList.remove("wiggle"); bow.setPointerCapture(e.pointerId); bow.style.transition = "none"; });
  bow.addEventListener("pointermove", (e) => {
    if (!dragging) return; const dx = e.clientX - sx, dy = e.clientY - sy; moved = Math.hypot(dx, dy);
    const k = Math.min(1, 110 / Math.max(moved, 1));
    bow.style.transform = `translate(-50%,-50%) translate(${dx * k * .7}px, ${dy * k * .7}px) rotate(${clamp(dx / 4, -25, 25)}deg) scale(${1 + Math.min(moved, 120) / 900})`;
    if (moved > 90) { dragging = false; bow.style.transition = ""; untie(); }
  });
  const end = () => {
    if (!dragging) return; dragging = false; bow.style.transition = "";
    if (moved < 12) {
      taps++;
      if (taps >= 2) return untie();
      hint.textContent = "almost… tug it once more 💕"; bow.style.transform = "translate(-50%,-50%) translateY(14px) scale(1.06)";
      playPop(); setTimeout(() => { if (!done) { bow.style.transform = ""; bow.classList.add("wiggle"); } }, 220);
    } else { bow.style.transform = ""; hint.textContent = "pull a little further ✨"; setTimeout(() => !done && bow.classList.add("wiggle"), 300); }
  };
  bow.addEventListener("pointerup", end); bow.addEventListener("pointercancel", end);
  bow.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); untie(); } });
}

/* ============================================================
   BOOK (home)
   ============================================================ */
function greeting() {
  const h = new Date().getHours(), n = S.settings.greetName || S.settings.title;
  if (h < 5) return `Midnight snack, ${n}? 🌙`;
  if (h < 12) return `Good morning, ${n} ☀️`;
  if (h < 17) return `Good afternoon, ${n} 🌼`;
  if (h < 21) return `Good evening, ${n} 🍲`;
  return `Cozy night, ${n} 🌙`;
}
/* ============================================================
   INGREDIENT KEYWORDS + PANTRY ("what can I make?")
   ============================================================ */
const KW_DROP = new Set(("a an the of and or to for with into plus about some few little bit handful pinch dash splash bunch " +
  "fresh freshly chopped finely roughly coarsely large small medium big extra ripe soft softened melted unsalted salted ground minced sliced diced cubed " +
  "grated shredded frozen organic virgin cold warm hot room temperature plain all purpose all-purpose whole raw cooked dried dry canned peeled crushed packed " +
  "light dark heaping level optional more good quality your favorite favourite homemade store bought store-bought beaten lightly thinly thick thin halved " +
  "quartered boneless skinless seedless sifted toasted roasted mashed crumbled divided taste needed garnish serving serve as such like other mixed " +
  "cup cups tbsp tsp tablespoon tablespoons teaspoon teaspoons g kg gram grams ml l liter litre oz ounce ounces lb lbs pound pounds can cans pack packs " +
  "packet stick sticks clove cloves slice slices piece pieces pcs bag jar bottle sprig sprigs leaves leaf stalk stalks head heads x").split(/\s+/));
const KW_KEEP_PLURAL = new Set(["molasses", "hummus", "couscous", "asparagus", "swiss", "brussels", "grits", "oats", "greens", "peas", "lentils", "chickpeas", "noodles"]);
function singular(w) {
  if (KW_KEEP_PLURAL.has(w) || w.length <= 3) return w;
  if (/ies$/.test(w)) return w.slice(0, -3) + "y";
  if (/(tomato|potato|mango|avocado)es$/.test(w)) return w.slice(0, -2);
  if (/ves$/.test(w)) return w.slice(0, -3) + "f";
  if (/(ch|sh|x)es$/.test(w)) return w.slice(0, -2);
  if (/ss$/.test(w)) return w;
  if (/s$/.test(w)) return w.slice(0, -1);
  return w;
}
function ingKeyword(name) {
  let s = String(name || "").toLowerCase().replace(/\(.*?\)/g, " ");
  s = s.split(/[,;]| for | to taste| or /)[0];
  s = s.replace(/[^a-zà-ÿ\s-]/g, " ");
  const words = s.split(/[\s-]+/).filter((w) => w && !KW_DROP.has(w) && !/^\d/.test(w));
  if (!words.length) return "";
  return words.slice(-2).map(singular).join(" ");
}
const STAPLES = new Set(["salt", "pepper", "black pepper", "water", "ice", "oil", "olive oil", "vegetable oil", "sea salt", "kosher salt", "cooking spray", "baking soda", "baking powder"]);
const KW_EMOJI = {
  egg: "🥚", flour: "🌾", butter: "🧈", milk: "🥛", sugar: "🍬", "brown sugar": "🍯", honey: "🍯", strawberry: "🍓", chocolate: "🍫", "chocolate chip": "🍫",
  cheese: "🧀", parmesan: "🧀", mozzarella: "🧀", tomato: "🍅", garlic: "🧄", onion: "🧅", lemon: "🍋", lime: "🍋", rice: "🍚", pasta: "🍝", spaghetti: "🍝",
  noodles: "🍜", chicken: "🍗", beef: "🥩", steak: "🥩", pork: "🥓", bacon: "🥓", potato: "🥔", carrot: "🥕", apple: "🍎", banana: "🍌", bread: "🍞",
  cream: "🍦", "heavy cream": "🥛", yogurt: "🥛", matcha: "🍵", tea: "🍵", coffee: "☕", espresso: "☕", cinnamon: "🍂", oil: "🫒", "olive oil": "🫒",
  chili: "🌶️", pepper: "🫑", "bell pepper": "🫑", fish: "🐟", salmon: "🐟", tuna: "🐟", shrimp: "🦐", mushroom: "🍄", avocado: "🥑", corn: "🌽",
  broccoli: "🥦", spinach: "🥬", lettuce: "🥬", cucumber: "🥒", orange: "🍊", peach: "🍑", cherry: "🍒", blueberry: "🫐", raspberry: "🍓", grape: "🍇",
  coconut: "🥥", vanilla: "🌼", nut: "🥜", peanut: "🥜", almond: "🌰", walnut: "🌰", oats: "🌾", salt: "🧂", "baking soda": "🧂", "baking powder": "🧂",
  yeast: "🍞", ginger: "🫚", basil: "🌿", parsley: "🌿", mint: "🌿", cilantro: "🌿", herb: "🌿", pumpkin: "🎃", mango: "🥭", pineapple: "🍍", watermelon: "🍉",
  pear: "🍐", kiwi: "🥝", beans: "🫘", bean: "🫘", chickpeas: "🫘", lentils: "🫘", tofu: "🍢", sausage: "🌭", ham: "🍖", turkey: "🦃", wine: "🍷",
  "condensed milk": "🥫", stock: "🍲", broth: "🍲", sauce: "🥫", ketchup: "🥫", mayo: "🥚", mayonnaise: "🥚", vinegar: "🍶", "soy sauce": "🍶",
  zucchini: "🥒", eggplant: "🍆", "sweet potato": "🍠", tortilla: "🌮", caramel: "🍮", marshmallow: "🍡", syrup: "🍁", "maple syrup": "🍁", nutella: "🍫", cocoa: "🍫"
};
function kwEmoji(k) {
  if (KW_EMOJI[k]) return KW_EMOJI[k];
  const parts = k.split(" ");
  for (let i = parts.length - 1; i >= 0; i--) if (KW_EMOJI[parts[i]]) return KW_EMOJI[parts[i]];
  return "🫙";
}
const PASTELS = ["#f7c5cf", "#f9dfa8", "#cfe3c4", "#c9dcf0", "#e3d3f3", "#ffd8bf", "#f4e6c8", "#d6eee9", "#f3b7a6", "#fbe1e3"];
function pastelFor(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PASTELS[h % PASTELS.length]; }
function autoKeywords(r) {
  const out = [];
  (r.ingredients || []).forEach((i) => String(i.name || "").split(/\s+(?:and|&|\+)\s+|\s*&\s*/i).forEach((part) => { const k = ingKeyword(part); if (k) out.push(k); }));
  return [...new Set(out)];
}
// keywords after the person's own fixes: {hide:[auto...], add:[...], map:{auto: fixed}}
function recipeKeywords(r) {
  const e = r.kw_edits || {}, hide = new Set(e.hide || []), map = e.map || {};
  const ks = autoKeywords(r).filter((k) => !hide.has(k)).map((k) => map[k] || k).filter((k) => !hide.has(k));
  return [...new Set([...ks, ...(e.add || [])])];
}
// the ones that matter for "what can I make" (staples skipped unless added by hand)
function keyKw(r) { const add = new Set(r.kw_edits?.add || []); return recipeKeywords(r).filter((k) => !STAPLES.has(k) || add.has(k)); }
function kwEditRemove(edits, r, k) {
  const e = { hide: [...(edits.hide || [])], add: [...(edits.add || [])], map: { ...(edits.map || {}) } };
  if (e.add.includes(k)) { e.add = e.add.filter((x) => x !== k); return e; }
  autoKeywords({ ...r, kw_edits: {} }).forEach((a) => { if ((e.map[a] || a) === k && !e.hide.includes(a)) e.hide.push(a); });
  if (!e.hide.includes(k)) e.hide.push(k);
  return e;
}
function kwEditRename(edits, r, k, to) {
  const e = { hide: [...(edits.hide || [])], add: [...(edits.add || [])], map: { ...(edits.map || {}) } };
  to = String(to || "").toLowerCase().trim(); if (!to || to === k) return e;
  if (e.add.includes(k)) { e.add = e.add.map((x) => (x === k ? to : x)); return e; }
  autoKeywords({ ...r, kw_edits: {} }).forEach((a) => { if ((e.map[a] || a) === k) e.map[a] = to; });
  e.hide = e.hide.filter((x) => x !== to);
  return e;
}
function kwEditAdd(edits, k) {
  const e = { hide: [...(edits.hide || [])], add: [...(edits.add || [])], map: { ...(edits.map || {}) } };
  k = String(k || "").toLowerCase().trim(); if (!k) return e;
  e.hide = e.hide.filter((x) => x !== k); if (!e.add.includes(k)) e.add.push(k);
  return e;
}
function kwEditorHTML(r, editing) {
  const ks = recipeKeywords(r);
  return ks.map((k) => `<span class="kw ${editing ? "edit" : ""} ${!editing && S.pantry.size && [...S.pantry].some((s) => kwMatch(k, s)) ? "have" : ""}">${kwEmoji(k)} ${esc(k)}${editing ? `<button data-kwr="${esc(k)}" aria-label="Rename">✎</button><button data-kwx="${esc(k)}" aria-label="Remove">✕</button>` : ""}</span>`).join("")
    + (editing ? `<button class="kw add" data-kwadd>＋ add</button>` : "");
}
const kwMatch = (k, s) => k === s || (" " + k + " ").includes(" " + s + " ") || (" " + s + " ").includes(" " + k + " ");
function pantryScore(r) {
  const req = keyKw(r);
  const sel = [...S.pantry];
  const missing = req.filter((k) => !sel.some((s) => kwMatch(k, s)));
  return { req, missing, have: req.length - missing.length };
}
function pantryItems() {
  const count = {};
  S.recipes.forEach((r) => keyKw(r).forEach((k) => { count[k] = (count[k] || 0) + 1; }));
  S.pantry.forEach((k) => { if (!(k in count)) count[k] = 0; });
  return Object.entries(count).sort((a, b) => (S.pantry.has(b[0]) - S.pantry.has(a[0])) || b[1] - a[1] || a[0].localeCompare(b[0]));
}
function savePantry() { local.set("pantry", [...S.pantry]); }
function kwChips(r, max = 6) {
  const ks = keyKw(r);
  return ks.slice(0, max).map((k) => `<span class="kw ${S.pantry.has(k) || [...S.pantry].some((s) => kwMatch(k, s)) ? "have" : ""}">${kwEmoji(k)} ${esc(k)}</span>`).join("") + (ks.length > max ? `<span class="kw more">+${ks.length - max}</span>` : "");
}

/* ---------- shelf of ingredient jars ---------- */
function pantryHTML() {
  const items = pantryItems();
  const sel = S.pantry.size;
  return `
  <div class="pantry-head">
    <h2 class="section-title" style="margin:14px 4px 0">What's in your kitchen? 🫙</h2>
    <div class="muted pantry-sub">${items.length ? (sel ? `${sel} picked · <button class="linkish" data-act="clear-pantry">clear</button>` : "tap what you have and see what you can make") : "jars appear here as you add recipes"}</div>
  </div>
  ${items.length ? `<div class="shelf-wrap"><div class="shelf" id="shelf">
    ${items.map(([k, n]) => `
      <button class="jar ing ${S.pantry.has(k) ? "active" : ""}" data-kw="${esc(k)}" aria-pressed="${S.pantry.has(k)}" aria-label="${esc(k)}">
        ${jarSVG({ color: pastelFor(k), emoji: kwEmoji(k) })}<span class="jar-label">${esc(k)}</span>
        ${S.pantry.has(k) ? `<span class="jar-count tick">✓</span>` : n > 1 ? `<span class="jar-count soft">${n}</span>` : ""}
      </button>`).join("")}
  </div><div class="plank"></div></div>` : ""}`;
}

/* ---------- quick kitchen timer ---------- */
/* ---------- spin-to-set timer dial ---------- */
let lastTickAt = 0;
function playTick() {
  if (!soundsOn()) return; const now = performance.now(); if (now - lastTickAt < 35) return; lastTickAt = now;
  const ctx = ac(); if (!ctx) return; const t = ctx.currentTime + .005;
  const o = ctx.createOscillator(); o.type = "triangle"; o.frequency.value = 2200;
  const g = ctx.createGain(); g.gain.setValueAtTime(.05, t); g.gain.exponentialRampToValueAtTime(.0001, t + .03);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .04);
}
function createDial(host, { value = 10, max = 600, onChange } = {}) {
  let v = clamp(Math.round(value) || 10, 1, max);
  const R = 88, C = 2 * Math.PI * R;
  let ticks = "";
  for (let i = 0; i < 60; i++) {
    const a = i * 6 * Math.PI / 180, big = i % 5 === 0, r1 = big ? 98 : 101, r2 = 106;
    ticks += `<line x1="${(110 + r1 * Math.sin(a)).toFixed(1)}" y1="${(110 - r1 * Math.cos(a)).toFixed(1)}" x2="${(110 + r2 * Math.sin(a)).toFixed(1)}" y2="${(110 - r2 * Math.cos(a)).toFixed(1)}" class="${big ? "tk big" : "tk"}"/>`;
  }
  const lbl = [[0, "60"], [15, "15"], [30, "30"], [45, "45"]].map(([m, t]) => { const a = m * 6 * Math.PI / 180; return `<text x="${(110 + 72 * Math.sin(a)).toFixed(1)}" y="${(114 - 72 * Math.cos(a)).toFixed(1)}" class="dl">${t}</text>`; }).join("");
  host.innerHTML = `
    <div class="dial" tabindex="0" role="slider" aria-label="Timer minutes" aria-valuemin="1" aria-valuemax="${max}">
      <svg viewBox="0 0 220 220" class="dial-svg">
        <circle cx="110" cy="110" r="108" class="dial-face"/>${ticks}${lbl}
        <circle cx="110" cy="110" r="${R}" class="dial-track"/>
        <circle cx="110" cy="110" r="${R}" class="dial-arc" transform="rotate(-90 110 110)" stroke-dasharray="${C.toFixed(1)}"/>
        <g class="dial-knob"><circle r="15"/><circle r="5" class="dot"/></g>
      </svg>
      <div class="dial-center">
        <input class="dial-input" type="number" inputmode="numeric" min="1" max="${max}" aria-label="Minutes">
        <div class="dial-unit">min</div><div class="dial-laps"></div>
      </div>
      <button type="button" class="dial-pm minus" aria-label="One minute less">−</button>
      <button type="button" class="dial-pm plus" aria-label="One minute more">+</button>
      <div class="dial-hint">spin me ↻</div>
    </div>`;
  const root = host.firstElementChild, svg = root.querySelector("svg"), arc = root.querySelector(".dial-arc"), knob = root.querySelector(".dial-knob"),
    input = root.querySelector(".dial-input"), laps = root.querySelector(".dial-laps");
  const render = () => {
    const within = v % 60 === 0 ? 60 : v % 60, frac = within / 60, th = frac * 2 * Math.PI;
    arc.style.strokeDashoffset = (C * (1 - frac)).toFixed(1);
    knob.setAttribute("transform", `translate(${(110 + R * Math.sin(th)).toFixed(1)} ${(110 - R * Math.cos(th)).toFixed(1)})`);
    if (document.activeElement !== input) input.value = v;
    laps.textContent = v >= 60 ? `${Math.floor(v / 60)} h ${v % 60 ? (v % 60) + " min" : ""}` : "";
    root.classList.toggle("lap", v > 60);
    root.setAttribute("aria-valuenow", v);
  };
  const set = (n, fromUser) => { n = clamp(Math.round(n), 1, max); if (n === v) return; v = n; render(); if (fromUser) { playTick(); navigator.vibrate?.(4); } onChange?.(v); };
  const angleAt = (e) => { const r = svg.getBoundingClientRect(); const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); return { a: (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360, d: Math.hypot(dx, dy) / (r.width / 2) }; };
  let drag = null;
  svg.addEventListener("pointerdown", (e) => { ac(); const p = angleAt(e); drag = { last: p.a, acc: 0, start: v, moved: 0, d: p.d, sx: e.clientX, sy: e.clientY }; svg.setPointerCapture(e.pointerId); root.classList.add("spinning"); root.querySelector(".dial-hint")?.remove(); });
  svg.addEventListener("pointermove", (e) => {
    if (!drag) return; const p = angleAt(e); let d = p.a - drag.last; if (d > 180) d -= 360; if (d < -180) d += 360;
    drag.last = p.a; drag.acc += d; drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy));
    set(drag.start + drag.acc / 6, true);
  });
  const end = (e) => {
    if (!drag) return; root.classList.remove("spinning");
    if (drag.moved < 4 && drag.d > .55) { const m = Math.round(angleAt(e).a / 6) || 60; set(Math.floor((v - 1) / 60) * 60 + m, true); }
    drag = null;
  };
  svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
  root.querySelector(".minus").onclick = () => set(v - 1, true);
  root.querySelector(".plus").onclick = () => set(v + 1, true);
  input.addEventListener("input", () => { const n = parseFloat(input.value); if (n > 0) set(n); });
  input.addEventListener("blur", render);
  root.addEventListener("keydown", (e) => { if (e.target === input) return; if (e.key === "ArrowUp" || e.key === "ArrowRight") { e.preventDefault(); set(v + 1, true); } if (e.key === "ArrowDown" || e.key === "ArrowLeft") { e.preventDefault(); set(v - 1, true); } });
  render();
  return { get value() { return v; }, set: (n) => set(n) };
}

/* ---------- quick kitchen timer ---------- */
function openQuickTimer(defaultLabel = "Kitchen timer", minutes = 10) {
  const { el, close } = sheet(`
    <div class="sheet-head"><h2>Kitchen timer ⏱</h2><button class="icon-btn" data-x aria-label="Close">✕</button></div>
    <label class="field"><span>🏷️ Name it</span><input id="qt-label" class="input" value="${esc(defaultLabel)}" maxlength="40" placeholder="e.g. cookies in the oven"></label>
    <div class="qt-dial" id="qt-dial"></div>
    <div class="qt-quick">${[1, 5, 10, 15, 30, 45, 60].map((m) => `<button data-min="${m}">${m < 60 ? m : "1h"}</button>`).join("")}</div>
    <button class="btn qt-start" id="qt-go">Start timer ⏱</button>
    <div class="muted" style="font-size:.85rem;text-align:center;margin-top:10px">Spin the dial, type the minutes, or tap a quick time. Running timers float at the bottom of every page.</div>`);
  const dial = createDial($("#qt-dial", el), { value: minutes });
  const start = () => { addTimer($("#qt-label", el).value.trim() || "Timer", dial.value); close(); };
  el.addEventListener("click", (e) => {
    if (e.target.closest("[data-x]")) return close();
    const b = e.target.closest("[data-min]"); if (b) { dial.set(+b.dataset.min); playTick(); return; }
    if (e.target.closest("#qt-go")) return start();
  });
  $(".dial-input", el).addEventListener("keydown", (e) => { if (e.key === "Enter") start(); });
}
const TIMER_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M9.5 2.5h5M18.5 6.5l1.5-1.5"/></svg>`;

function filteredRecipes() {
  const q = S.q.trim().toLowerCase();
  return S.recipes.filter((r) => {
    if (S.filter === "fav" && !r.favorite) return false;
    if (S.section === "none" && r.jar_id && jarById(r.jar_id)) return false;
    if (S.section !== "all" && S.section !== "none" && r.jar_id !== S.section) return false;
    if (!q) return true;
    const hay = [r.title, r.description, ...(r.tags || []), ...(r.ingredients || []).map((i) => i.name), ...recipeKeywords(r)].join(" ").toLowerCase();
    return hay.includes(q);
  });
}
function cardHTML(r, badge = "") {
  const img = r.cover_path && S.urls[r.cover_path];
  const serv = S.cardServ[r.id] ?? (r.servings || 1), f = serv / (r.servings || 1);
  const total = (r.prep_min || 0) + (r.cook_min || 0);
  const emo = [...new Set(keyKw(r).map(kwEmoji))].filter((e) => e !== "🫙").slice(0, 5).join("");
  return `
  <div class="card ${S.flipped.has(r.id) ? "flipped" : ""}" data-card="${esc(r.id)}" style="--jar-color:${pastelFor(r.id || r.title)}">
    <div class="card-inner">
      <div class="card-face card-front" data-flip>
        <div class="card-photo">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="emoji">${esc(r.emoji || "🍳")}</span>`}
          ${badge}
          <button class="card-heart" data-fav="${esc(r.id)}" aria-label="Favorite">${r.favorite ? "💗" : "🤍"}</button></div>
        <div class="card-body">
          <h3 class="card-title">${esc(r.title)}</h3>
          <div class="card-meta">${S.section === "all" && jarById(r.jar_id) ? `<span class="chip">${esc(jarById(r.jar_id).emoji)} ${esc(jarById(r.jar_id).name)}</span>` : ""}${total ? `<span class="chip">⏱ ${total} min</span>` : ""}${emo ? `<span class="chip emo">${emo}</span>` : ""}</div>
        </div>
        <span class="flip-hint">tap to flip ↻</span>
      </div>
      <div class="card-face card-back" data-flip>
        <h4>${esc(r.emoji || "🍳")} Ingredients</h4>
        <div class="serv">Serves
          <span class="stepper"><button data-cserv="-1" data-id="${esc(r.id)}" aria-label="Fewer">−</button><span>${serv}</span><button data-cserv="1" data-id="${esc(r.id)}" aria-label="More">+</button></span>
        </div>
        <ul>${(r.ingredients || []).map((i) => `<li><b>${esc([scaleQty(i.qty, f), i.unit].filter(Boolean).join(" "))}</b><span>${esc(i.name)}</span></li>`).join("") || `<li class="muted">No ingredients yet</li>`}</ul>
        <button class="btn small open-btn" data-open="${esc(r.id)}">Open recipe →</button>
      </div>
    </div>
  </div>`;
}
function badgeFor(r) {
  if (!S.pantry.size) return "";
  const sc = pantryScore(r);
  if (!sc.missing.length) return `<span class="card-badge ready">✅ you have it all</span>`;
  return `<span class="card-badge miss">need: ${esc(sc.missing.slice(0, 2).join(", "))}${sc.missing.length > 2 ? ` +${sc.missing.length - 2}` : ""}</span>`;
}
function renderCards() {
  const list = filteredRecipes(); const box = $("#list"); if (!box) return;
  const empty = (big, msg, btn) => `<div class="empty"><div class="big">${big}</div><span class="hand">${msg}</span>${btn ? `<button class="btn" data-act="new-recipe" style="margin-top:10px">Add a recipe ✍️</button>` : ""}</div>`;
  const favBtn = `<button class="chip-toggle ${S.filter === "fav" ? "on" : ""}" data-act="fav-toggle">💗 Favorites</button>`;
  if (S.pantry.size) {
    const scored = list.map((r) => ({ r, sc: pantryScore(r) }));
    const ready = scored.filter((x) => !x.sc.missing.length);
    const almost = scored.filter((x) => x.sc.missing.length && x.sc.missing.length <= 2 && x.sc.have > 0).sort((a, b) => a.sc.missing.length - b.sc.missing.length);
    const rest = list.length - ready.length - almost.length;
    box.innerHTML = `
      <div class="list-head"><h2 class="section-title">${sectionLabel() ? esc(sectionLabel()) + " · " : ""}Ready to cook ✅ <span class="count">${ready.length}</span></h2>${favBtn}</div>
      ${ready.length ? `<div class="cards">${ready.map((x) => cardHTML(x.r, badgeFor(x.r))).join("")}</div>` : empty("🫙", "nothing fully ready yet, pick a few more ingredients")}
      ${almost.length ? `<h2 class="section-title">Almost! missing 1–2 things 🛒 <span class="count">${almost.length}</span></h2><div class="cards">${almost.map((x) => cardHTML(x.r, badgeFor(x.r))).join("")}</div>` : ""}
      ${rest > 0 ? `<div class="muted rest-note">${rest} more recipe${rest === 1 ? "" : "s"} need${rest === 1 ? "s" : ""} other things · <button class="linkish" data-act="clear-pantry">show everything</button></div>` : ""}`;
    return;
  }
  const label = (sectionLabel() || "All recipes") + (S.filter === "fav" ? " · 💗" : "");
  box.innerHTML = `
    <div class="list-head"><h2 class="section-title">${label} <span class="count">${list.length}</span></h2>${favBtn}</div>
    ${list.length ? `<div class="cards">${list.map((r) => cardHTML(r)).join("")}</div>`
      : S.q ? empty("🔍", "nothing found… yet!") : S.filter === "fav" ? empty("💗", "tap 🤍 on a recipe to keep it here") : empty("🥄", sectionLabel() ? `the ${sectionLabel()} chapter is waiting for its first recipe` : "this page is waiting for a recipe", true)}`;
}
/* ---------- sections (chapters of the book) ---------- */
function sectionLabel() {
  if (S.section === "all") return "";
  if (S.section === "none") return "📎 Unsorted";
  const j = jarById(S.section); return j ? `${j.emoji} ${j.name}` : "";
}
function sectionsHTML() {
  if (S.section !== "all" && S.section !== "none" && !jarById(S.section)) S.section = "all";
  const count = (id) => S.recipes.filter((r) => r.jar_id === id).length;
  const unsorted = S.recipes.filter((r) => !r.jar_id || !jarById(r.jar_id)).length;
  const tab = (key, emoji, name, n, color) => `<button class="sec-tab ${S.section === key ? "on" : ""}" data-sec="${esc(key)}" style="--sc:${esc(color || "var(--accent-soft)")}"><span class="se">${esc(emoji)}</span><span class="sn">${esc(name)}</span>${n ? `<i>${n}</i>` : ""}</button>`;
  return `<div class="sections"><div class="sec-scroll">
    ${tab("all", "📖", "Everything", S.recipes.length, "#f3e3d3")}
    ${S.jars.map((j) => tab(j.id, j.emoji || "🍽️", j.name, count(j.id), j.color)).join("")}
    ${unsorted && S.jars.length ? tab("none", "📎", "Unsorted", unsorted, "#eee") : ""}
    <button class="sec-tab edit" data-act="edit-sections" aria-label="Edit sections">✎ <span class="sn">Sections</span></button>
  </div></div>`;
}
function renderSections() { const w = $("#sections"); if (!w) return; const sc = $(".sec-scroll", w)?.scrollLeft || 0; w.innerHTML = sectionsHTML(); const n = $(".sec-scroll", w); if (n) n.scrollLeft = sc; }
function openSectionsEditor() {
  const { el, close } = sheet(`
    <div class="sheet-head"><h2>Sections 📑</h2><button class="icon-btn" data-x aria-label="Close">✕</button></div>
    <div class="muted" style="font-size:.88rem;margin:-6px 0 12px">Like chapters in the book. Rename them, pick an emoji and color, move them up or down, or add new ones.</div>
    <div id="sec-list" class="sec-list"></div>
    <div class="row" style="margin-top:12px"><input class="input" id="sec-new-emoji" value="🍽️" maxlength="4" style="width:60px;text-align:center;font-size:1.2rem"><input class="input grow" id="sec-new" placeholder="New section, e.g. Date Night" maxlength="28"><button class="btn small" id="sec-add">＋ Add</button></div>`, { onClose: () => route() });
  const draw = () => {
    $("#sec-list", el).innerHTML = S.jars.map((j, i) => `
      <div class="sec-row" data-id="${esc(j.id)}" style="--sc:${esc(j.color || "#eee")}">
        <input class="input se" data-f="emoji" value="${esc(j.emoji || "🍽️")}" maxlength="4" aria-label="Emoji">
        <input class="input grow" data-f="name" value="${esc(j.name)}" maxlength="28" aria-label="Name">
        <div class="sec-colors">${JAR_COLORS.map((c) => `<button class="dot ${c === j.color ? "sel" : ""}" data-color="${c}" style="background:${c}" aria-label="Color"></button>`).join("")}</div>
        <div class="sec-btns"><button data-mv="-1" ${i === 0 ? "disabled" : ""} aria-label="Move up">↑</button><button data-mv="1" ${i === S.jars.length - 1 ? "disabled" : ""} aria-label="Move down">↓</button><button data-del aria-label="Delete">🗑</button></div>
      </div>`).join("") || `<div class="muted">No sections yet, add one below 💕</div>`;
  };
  draw();
  const save = async (j) => { try { const saved = await S.store.saveJar(j); Object.assign(j, saved); } catch { toast("Couldn't save 😢"); } };
  let t;
  el.addEventListener("input", (e) => {
    const row = e.target.closest(".sec-row"); if (!row || !e.target.dataset.f) return;
    const j = jarById(row.dataset.id); j[e.target.dataset.f] = e.target.value; clearTimeout(t); t = setTimeout(() => save(j), 500);
  });
  el.addEventListener("click", async (e) => {
    const tg = e.target;
    if (tg.closest("[data-x]")) return close();
    const row = tg.closest(".sec-row"); const j = row && jarById(row.dataset.id);
    const c = tg.closest("[data-color]"); if (c && j) { j.color = c.dataset.color; draw(); return save(j); }
    const mv = tg.closest("[data-mv]");
    if (mv && j) {
      const i = S.jars.indexOf(j), k = i + +mv.dataset.mv; if (k < 0 || k >= S.jars.length) return;
      [S.jars[i], S.jars[k]] = [S.jars[k], S.jars[i]]; S.jars.forEach((x, n) => (x.sort = n + 1)); draw();
      for (const x of [S.jars[i], S.jars[k]]) await save(x); return;
    }
    if (tg.closest("[data-del]") && j) {
      const n = S.recipes.filter((r) => r.jar_id === j.id).length;
      if (!confirm(`Delete the "${j.name}" section?${n ? ` Its ${n} recipe${n > 1 ? "s" : ""} stay in the book, just unsorted.` : ""}`)) return;
      try { await S.store.deleteJar(j.id); S.jars = S.jars.filter((x) => x.id !== j.id); S.recipes.forEach((r) => { if (r.jar_id === j.id) r.jar_id = null; }); if (S.section === j.id) S.section = "all"; draw(); } catch { toast("Couldn't delete 😢"); }
      return;
    }
    if (tg.closest("#sec-add")) {
      const name = $("#sec-new", el).value.trim(); if (!name) { toast("Name the section 💕"); return $("#sec-new", el).focus(); }
      try { const saved = await S.store.saveJar({ name, emoji: $("#sec-new-emoji", el).value.trim() || "🍽️", color: JAR_COLORS[S.jars.length % JAR_COLORS.length], sort: S.jars.length + 1 }); S.jars.push(saved); $("#sec-new", el).value = ""; playPop(); draw(); } catch { toast("Couldn't add 😢"); }
    }
  });
}
function renderShelf() {
  const shelf = $("#shelf"), sl = shelf?.scrollLeft || 0; const w = $("#pantry"); if (!w) return;
  w.innerHTML = pantryHTML(); const ns = $("#shelf"); if (ns) ns.scrollLeft = sl;
}
function renderBook() {
  const s = S.settings;
  setView("book", `
  <section id="book-view">
    <div class="topbar">
      <button class="book-chip" data-act="cover" aria-label="Back to cover"><span class="mini-cover" style="--cover:${esc(s.coverColor)}">${esc(s.emblem)}</span><b>${esc(s.title)}</b></button>
      <label class="search">${ICON.search}<input id="q" type="search" placeholder="Search recipes or ingredients…" value="${esc(S.q)}"></label>
      <button class="icon-btn" data-act="timer" aria-label="Kitchen timer">${TIMER_ICON}</button>
      <button class="icon-btn" data-act="settings" aria-label="Settings">${ICON.gear}</button>
    </div>
    <div class="page">
      <div class="greeting">${esc(greeting())}</div>
      <div id="sections">${sectionsHTML()}</div>
      <div id="pantry">${pantryHTML()}</div>
      <div id="list"></div>
    </div>
    <button class="fab" data-act="new-recipe" aria-label="Add recipe">+</button>
  </section>`);
  renderCards();
  app().oninput = (e) => { if (e.target.id === "q") { S.q = e.target.value; renderCards(); } };
  app().onclick = async (e) => {
    const t = e.target;
    const act = t.closest("[data-act]")?.dataset.act;
    if (act === "cover") return go("#/");
    if (act === "settings") return openSettings();
    if (act === "timer") return openQuickTimer();
    if (act === "new-recipe") return openRecipeWriter(null);
    if (act === "edit-sections") return openSectionsEditor();
    const sec = t.closest("[data-sec]");
    if (sec) { S.section = sec.dataset.sec; local.set("section", S.section); playFlutter(); renderSections(); return renderCards(); }
    if (act === "fav-toggle") { S.filter = S.filter === "fav" ? "all" : "fav"; playPop(); return renderCards(); }
    if (act === "clear-pantry") { S.pantry.clear(); savePantry(); renderShelf(); return renderCards(); }
    const kw = t.closest("[data-kw]");
    if (kw) { const k = kw.dataset.kw; S.pantry.has(k) ? S.pantry.delete(k) : S.pantry.add(k); savePantry(); playPop(); renderShelf(); return renderCards(); }
    const fav = t.closest("[data-fav]"); if (fav) return toggleFav(fav.dataset.fav);
    const cs = t.closest("[data-cserv]");
    if (cs) { const r = recipeById(cs.dataset.id); S.cardServ[r.id] = clamp((S.cardServ[r.id] ?? r.servings ?? 1) + +cs.dataset.cserv, 1, 99); const card = t.closest(".card"); card.outerHTML = cardHTML(r, badgeFor(r)); return; }
    const op = t.closest("[data-open]"); if (op) return go("#/r/" + op.dataset.open);
    const flip = t.closest("[data-flip]");
    if (flip && !t.closest("ul")) { const card = flip.closest(".card"); const id = card.dataset.card; card.classList.toggle("flipped"); card.classList.contains("flipped") ? S.flipped.add(id) : S.flipped.delete(id); }
  };
}
async function toggleFav(id) {
  const r = recipeById(id); r.favorite = !r.favorite; playPop();
  $$(`[data-fav="${CSS.escape(id)}"]`).forEach((b) => (b.textContent = r.favorite ? "💗" : "🤍"));
  if (currentView === "book" && S.filter === "fav") renderCards();
  try { await S.store.setFavorite(id, r.favorite); } catch (e) { r.favorite = !r.favorite; toast("Couldn't save 😢"); }
}

/* ============================================================
   RECIPE PAGE
   ============================================================ */
const R = { id: null, notes: [], media: [], noteColor: "yellow", kwEdit: false };
function detectMinutes(text) {
  const m = String(text).match(/(\d+(?:[.,]\d+)?)\s*(?:-|–|to)?\s*(?:\d+\s*)?(min|mins|minute|minutes|hr|hrs|hour|hours)\b/i);
  if (!m) return null; const n = parseFloat(m[1].replace(",", ".")); return /h/i.test(m[2]) ? n * 60 : n;
}
function shortStep(text) {
  let t = String(text || "").replace(/\(.*?\)/g, " ")
    .replace(/\s*(?:for|about|around|approx\.?|another|until|in)?\s*\d+(?:[.,]\d+)?\s*(?:-|–|to)?\s*\d*\s*(?:min|mins|minutes?|hrs?|hours?)\b\.?/gi, " ")
    .replace(/\s+/g, " ").trim().replace(/[.,;:!]+$/, "");
  const w = t.split(" ").filter(Boolean);
  return (w.slice(0, 5).join(" ") + (w.length > 5 ? "…" : "")) || "Timer";
}
const timerName = (s) => (s && s.timer_label) || shortStep(s && s.text);
async function renderRecipe(id) {
  let r = recipeById(id);
  if (!r) { if (!S.recipes.length) { try { await loadAll(); } catch {} r = recipeById(id); } if (!r) { toast("That recipe went missing 🥲"); return go("#/book"); } }
  if (R.id !== id) { R.id = id; R.notes = []; R.media = []; }
  drawRecipe(r);
  try {
    const [notes, media] = await Promise.all([S.store.listNotes(id), S.store.listMedia(id)]);
    R.notes = notes; R.media = media;
    await refreshUrls(media.map((m) => m.path));
    if (R.id === id && currentView === "recipe") drawRecipe(r, true);
  } catch (e) { console.error(e); toast("Couldn't load notes and photos"); }
}
function drawRecipe(r, keepScroll) {
  const y = window.scrollY; const jar = jarById(r.jar_id), img = r.cover_path && S.urls[r.cover_path];
  const serv = S.viewServ[r.id] ?? (r.servings || 1), f = serv / (r.servings || 1);
  const checked = S.checked[r.id] || (S.checked[r.id] = new Set());
  const photos = R.media.filter((m) => m.kind === "photo"), memos = R.media.filter((m) => m.kind === "voice");
  setView("recipe", `
  <section id="recipe-view">
    <div class="topbar">
      <button class="icon-btn" data-act="back" aria-label="Back">${ICON.back}</button>
      <div class="grow"></div>
      <button class="icon-btn" data-act="timer" aria-label="Kitchen timer">${TIMER_ICON}</button>
      <button class="btn small" data-act="cook">👩‍🍳 Cook mode</button>
      <button class="icon-btn" data-act="edit" aria-label="Edit">${ICON.pencil}</button>
    </div>
    <div class="page"><article class="paper" style="--jar-color:${pastelFor(r.id)}">
      <div class="recipe-hero">${img ? `<img src="${esc(img)}" alt="">` : `<span>${esc(r.emoji || "🍳")}</span>`}
        <div class="hero-actions"><button class="icon-btn" data-fav="${esc(r.id)}" aria-label="Favorite">${r.favorite ? "💗" : "🤍"}</button></div></div>
      <div class="recipe-head">
        <h1>${esc(r.title)}</h1>
        ${r.description ? `<p class="desc">${esc(r.description)}</p>` : ""}
        <div class="row wrap">
          ${jar ? `<button class="chip sec-chip" data-gosec="${esc(jar.id)}" style="background:${esc(jar.color || "var(--chip)")};color:#4b3a37">${esc(jar.emoji)} ${esc(jar.name)}</button>` : ""}
          ${byLine(r.created_by) ? `<span class="chip">✍️ added by ${esc(byLine(r.created_by).replace(/^— /, ""))}</span>` : ""}
          ${r.prep_min ? `<span class="chip">🥣 prep ${r.prep_min} min</span>` : ""}
          ${r.cook_min ? `<span class="chip">🔥 cook ${r.cook_min} min</span>` : ""}
          ${(r.tags || []).map((t) => `<span class="chip">#${esc(t)}</span>`).join("")}
        </div>
        <div class="kw-row" id="kw-row"><span class="kw-label">key ingredients</span>${kwEditorHTML(r, R.kwEdit)}<button class="kw-fix" data-act="kw-edit">${R.kwEdit ? "✓ done" : "✏️ fix"}</button></div>
      </div>
      <div class="recipe-cols">
        <div class="r-section">
          <h3>Ingredients <span class="stepper"><button data-vserv="-1" aria-label="Fewer">−</button><span>${serv}</span><button data-vserv="1" aria-label="More">+</button></span></h3>
          <ul class="ing-list">${(r.ingredients || []).map((i, k) => `<li data-ing="${k}" class="${checked.has(k) ? "done" : ""}"><span class="tick">✓</span><span class="txt"><b>${esc([scaleQty(i.qty, f), i.unit].filter(Boolean).join(" "))}</b> ${esc(i.name)}</span></li>`).join("") || `<li class="muted">No ingredients yet</li>`}</ul>
        </div>
        <div class="r-section">
          <h3>Steps</h3>
          <ol class="steps">${(r.steps || []).map((s, k) => { const mins = s.timer_min || detectMinutes(s.text); return `<li><div><div class="step-txt">${esc(s.text)}</div>${mins ? `<button class="timer-btn" data-timer="${k}">⏱ ${fmtNum(mins)} min · ${esc(timerName(s))}</button>` : ""}</div></li>`; }).join("") || `<li class="muted">No steps yet</li>`}</ol>
        </div>
      </div>
      <div style="padding:0 24px 26px">
        <div class="r-section"><h3>Photos 📸 <span class="count muted" style="font-size:.85rem">${photos.length || ""}</span></h3>
          <div class="gallery">
            ${photos.map((p, k) => `<div class="polaroid" data-photo="${esc(p.id)}" style="--rot:${[-2, 1.5, -1, 2, -1.5][k % 5]}deg"><img src="${esc(S.urls[p.path] || "")}" alt="" loading="lazy"><span class="cap">${esc(p.caption || "")}</span></div>`).join("")}
            <button class="add-tile" data-act="add-photo"><div><span>＋</span>add photo</div></button>
          </div></div>
        <div class="r-section"><h3>Voice memos 🎙️</h3>
          <div class="memos" id="memos">
            ${memos.map(memoHTML).join("")}
            <div id="rec-slot"><button class="btn soft" data-act="record">🎙️ Record a voice memo</button></div>
          </div></div>
        <div class="r-section"><h3>Little notes 📝</h3>
          <div class="notes">
            ${R.notes.map((n, k) => noteCardHTML(noteStyle(n), n.body, { meta: [byLine(n.created_by), timeAgo(n.updated_at || n.created_at)].filter(Boolean).join(" · "), attrs: `data-note="${esc(n.id)}" role="button" tabindex="0" aria-label="Edit note"`, k })).join("")}
            <button class="add-tile note-add" data-act="new-note"><div><span>＋</span>new note</div></button>
          </div></div>
        <div style="text-align:center;margin-top:30px"><button class="btn ghost small" data-act="delete">🗑 Delete this recipe</button></div>
      </div>
    </article></div>
  </section>`);
  if (keepScroll) window.scrollTo(0, y);
  app().onclick = async (e) => {
    const t = e.target, act = t.closest("[data-act]")?.dataset.act;
    if (act === "back") return go("#/book");
    if (act === "edit") return openRecipeWriter(r);
    if (act === "timer") return openQuickTimer(r.title);
    const gs = t.closest("[data-gosec]"); if (gs) { S.section = gs.dataset.gosec; local.set("section", S.section); return go("#/book"); }
    if (act === "kw-edit") { R.kwEdit = !R.kwEdit; return drawRecipe(r, true); }
    const kx = t.closest("[data-kwx]"), kr = t.closest("[data-kwr]"), ka = t.closest("[data-kwadd]");
    if (kx || kr || ka) {
      let ed = r.kw_edits || {};
      if (kx) ed = kwEditRemove(ed, r, kx.dataset.kwx);
      if (kr) { const v = prompt("What should this ingredient be called?", kr.dataset.kwr); if (v == null) return; ed = kwEditRename(ed, r, kr.dataset.kwr, v); }
      if (ka) { const v = prompt("Add a key ingredient (e.g. strawberry)", ""); if (!v) return; ed = kwEditAdd(ed, v); }
      r.kw_edits = ed; drawRecipe(r, true);
      try { Object.assign(r, await S.store.saveRecipe({ ...r })); } catch { toast("Couldn't save 😢"); }
      return;
    }
    if (act === "cook") return go(`#/r/${r.id}/cook`);
    if (act === "add-photo") return addPhoto(r);
    if (act === "record") return startRecording(r);
    if (act === "new-note") return openNoteDesigner(r, null);
    if (act === "delete") return deleteRecipe(r);
    const fav = t.closest("[data-fav]"); if (fav) return toggleFav(r.id);
    const vs = t.closest("[data-vserv]"); if (vs) { S.viewServ[r.id] = clamp(serv + +vs.dataset.vserv, 1, 99); return drawRecipe(r, true); }
    const ing = t.closest("[data-ing]"); if (ing) { const k = +ing.dataset.ing; checked.has(k) ? checked.delete(k) : checked.add(k); ing.classList.toggle("done"); return; }
    const tm = t.closest("[data-timer]"); if (tm) { const s = r.steps[+tm.dataset.timer]; return addTimer(`${timerName(s)} · ${r.title}`, s.timer_min || detectMinutes(s.text)); }
    const nt = t.closest("[data-note]"); if (nt) return openNoteDesigner(r, R.notes.find((n) => n.id === nt.dataset.note));
    const ph = t.closest("[data-photo]"); if (ph) return openLightbox(R.media.find((m) => m.id === ph.dataset.photo), r);
    const pl = t.closest("[data-play]"); if (pl) return togglePlay(pl.dataset.play);
    const dm = t.closest("[data-delmemo]"); if (dm) return deleteMemo(dm.dataset.delmemo, r);
  };
}
async function addPhoto(r) {
  const file = await pickFile("image/*"); if (!file) return;
  toast("Adding photo… 📸", 8000);
  try {
    const blob = await compressImage(file);
    const m = await S.store.addMedia(r.id, "photo", blob);
    if (!r.cover_path) { r.cover_path = m.path; const saved = await S.store.saveRecipe({ ...r }); Object.assign(r, saved); }
    R.media.push(m); await refreshUrls([m.path]); toast("Photo added 💕"); drawRecipe(r, true);
  } catch (e) { console.error(e); toast("Couldn't add photo 😢 " + (e.message || "")); }
}
async function deleteRecipe(r) {
  if (!confirm(`Move "${r.title}" to Recently deleted? You can bring it back any time from Settings.`)) return;
  try {
    await S.store.deleteRecipe(r.id); S.recipes = S.recipes.filter((x) => x.id !== r.id); go("#/book");
    toastUndo("Moved to Recently deleted 🗑", async () => { await S.store.restore("recipe", r.id); S.recipes.unshift(r); route(); toast("Brought back 💕"); });
  }
  catch (e) { toast("Couldn't delete 😢"); }
}

/* ---------- note designer ---------- */
const NOTE_PAPERS = { sticky: "Sticky note", lined: "Notebook", card: "Recipe card", grid: "Grid paper", kraft: "Kraft tag", chalk: "Chalkboard", receipt: "Receipt", torn: "Torn page", cloud: "Cloud" };
const NOTE_FONTS = {
  hand:   ["Handwritten", "var(--font-hand)", 1.4],
  marker: ["Marker", "'Gochi Hand', var(--font-hand)", 1.2],
  neat:   ["Neat", "var(--font-body)", 1],
  fancy:  ["Fancy", "var(--font-title)", 1.08],
  type:   ["Typewriter", "'Courier Prime', 'Courier New', monospace", .95]
};
const NOTE_SIZES = { s: .85, m: 1, l: 1.25 };
const NOTE_DECOS = { tape: "Tape", washi: "Washi tape", pin: "Pin", clip: "Paperclip", none: "None" };
const NOTE_BGS = ["#fff1a8", "#ffd3dc", "#d3f2df", "#d4e6fb", "#e7dafa", "#ffdcc2", "#ffffff", "#fdf6e3", "#d8b48a", "#3d5a4a", "#2f3542"];
const NOTE_INKS = ["#4b3a37", "#2f3a56", "#7a2e3b", "#2f5d46", "#6b4fa0", "#c2410c", "#ffffff", "#f4f1e8"];
const DECO_COLORS = ["#ffffff", "#f3cf6f", "#f08ea2", "#98d4b0", "#9fc3ec", "#c9b3e6", "#e05a6a", "#d8b48a"];
const STICKERS = ["", "🍓", "💕", "⭐", "🌸", "🍋", "🧁", "🔥", "✨", "🐰", "🍵", "👩‍🍳", "✅", "⚠️", "🌶️", "🥄"];
const NOTE_DEFAULT = { paper: "sticky", bg: "#fff1a8", ink: "#4b3a37", font: "hand", size: "m", deco: "tape", decoColor: "#ffffff", sticker: "", tilt: true, align: "left" };
const NOTE_PRESETS = [
  { id: "b-sticky",   name: "Classic sticky",  style: { ...NOTE_DEFAULT } },
  { id: "b-love",     name: "Love note",       style: { paper: "sticky", bg: "#ffd3dc", ink: "#7a2e3b", font: "hand", size: "l", deco: "washi", decoColor: "#f08ea2", sticker: "💕", tilt: true, align: "center" } },
  { id: "b-notebook", name: "Notebook page",   style: { paper: "lined", bg: "#ffffff", ink: "#2f3a56", font: "hand", size: "m", deco: "clip", decoColor: "#ffffff", sticker: "", tilt: false, align: "left" } },
  { id: "b-card",     name: "Grandma's card",  style: { paper: "card", bg: "#fdf6e3", ink: "#7a2e3b", font: "fancy", size: "m", deco: "pin", decoColor: "#e05a6a", sticker: "", tilt: true, align: "left" } },
  { id: "b-kraft",    name: "Kraft tag",       style: { paper: "kraft", bg: "#d8b48a", ink: "#4b3a37", font: "type", size: "s", deco: "none", decoColor: "#ffffff", sticker: "", tilt: true, align: "left" } },
  { id: "b-chalk",    name: "Café chalkboard", style: { paper: "chalk", bg: "#3d5a4a", ink: "#f4f1e8", font: "marker", size: "m", deco: "none", decoColor: "#ffffff", sticker: "", tilt: false, align: "center" } },
  { id: "b-receipt",  name: "Receipt",         style: { paper: "receipt", bg: "#ffffff", ink: "#2f3542", font: "type", size: "s", deco: "none", decoColor: "#ffffff", sticker: "", tilt: false, align: "left" } },
  { id: "b-grid",     name: "Grid journal",    style: { paper: "grid", bg: "#ffffff", ink: "#2f5d46", font: "neat", size: "s", deco: "washi", decoColor: "#98d4b0", sticker: "🍵", tilt: false, align: "left" } },
  { id: "b-cloud",    name: "Dreamy cloud",    style: { paper: "cloud", bg: "#d4e6fb", ink: "#2f3a56", font: "hand", size: "m", deco: "none", decoColor: "#ffffff", sticker: "✨", tilt: false, align: "center" } },
  { id: "b-torn",     name: "Torn page",       style: { paper: "torn", bg: "#fdf6e3", ink: "#4b3a37", font: "hand", size: "m", deco: "tape", decoColor: "#f3cf6f", sticker: "", tilt: true, align: "left" } }
];
const LEGACY_NOTE_BG = { yellow: "#fff1a8", pink: "#ffd3dc", mint: "#d3f2df", blue: "#d4e6fb", lilac: "#e7dafa", peach: "#ffdcc2" };
function noteStyle(n) {
  if (n && n.style && n.style.paper) return { ...NOTE_DEFAULT, ...n.style };
  return { ...NOTE_DEFAULT, bg: LEGACY_NOTE_BG[n?.color] || NOTE_DEFAULT.bg };
}
const CLIP_SVG = `<svg viewBox="0 0 24 48" width="16" height="34" fill="none" stroke="#8f99a5" stroke-width="2.6" stroke-linecap="round"><path d="M17 14v22a5 5 0 0 1-10 0V9a3.5 3.5 0 0 1 7 0v24"/></svg>`;
function noteCardHTML(st, body, { meta = "", attrs = "", k = 0, placeholder = "" } = {}) {
  const f = NOTE_FONTS[st.font] || NOTE_FONTS.hand;
  const size = (f[2] * (NOTE_SIZES[st.size] || 1)).toFixed(3) + "rem";
  const rot = st.tilt ? [1.2, -1.6, 2, -1, 1.5][k % 5] : 0;
  const deco = { tape: `<span class="dk dk-tape"></span>`, washi: `<span class="dk dk-washi"></span>`, pin: `<span class="dk dk-pin"></span>`, clip: `<span class="dk dk-clip">${CLIP_SVG}</span>`, none: "" }[st.deco] || "";
  return `<div class="pn-wrap" ${attrs} style="--nbg:${esc(st.bg)};--nink:${esc(st.ink)};--nfont:${f[1]};--nsize:${size};--deco:${esc(st.decoColor)};--rot:${rot}deg">
    <div class="pn p-${esc(st.paper)} a-${st.align === "center" ? "center" : "left"}">
      <div class="pn-body">${body ? esc(body) : `<span class="pn-ph">${esc(placeholder || "write something sweet…")}</span>`}</div>
      ${meta ? `<span class="pn-meta">${esc(meta)}</span>` : ""}
    </div>${deco}${st.sticker ? `<span class="pn-sticker">${esc(st.sticker)}</span>` : ""}
  </div>`;
}
function notePresetsAll() { return NOTE_PRESETS.concat((S.settings.notePresets || []).map((p) => ({ ...p, mine: true }))); }

function openNoteDesigner(r, note) {
  const isNew = !note;
  let st = isNew ? { ...NOTE_DEFAULT, ...local.get("lastNoteStyle", {}) } : noteStyle(note);
  let body = note?.body || "";
  let activePreset = null;
  const { el, close } = sheet(`
    <div class="sheet-head"><h2>${isNew ? "New note 📝" : "Edit note"}</h2><button class="icon-btn" data-x aria-label="Close">✕</button></div>
    <div class="designer">
      <div class="dz-preview"><div class="dz-stage" id="dz-stage"></div></div>
      <div class="dz-text"><textarea class="input" id="dz-body" placeholder="add more garlic next time…" rows="4">${esc(body)}</textarea></div>
      <div class="dz-controls" id="dz-controls"></div>
    </div>
    <div class="sheet-foot">${isNew ? "" : `<button class="btn ghost" id="dz-del" style="margin-right:auto">🗑 Delete</button>`}<button class="btn ghost" data-x>Cancel</button><button class="btn" id="dz-save">${isNew ? "Stick it 📌" : "Save note"}</button></div>`);
  el.classList.add("wide");
  const drawPreview = () => { $("#dz-stage", el).innerHTML = noteCardHTML(st, body, { meta: [byLine(isNew ? S.store.myId?.() : note.created_by), isNew ? "just now" : timeAgo(note.updated_at || note.created_at)].filter(Boolean).join(" · "), placeholder: "your note shows up here ✨" }); };
  const sw = (list, key, cls = "swatch") => list.map((c) => `<button class="${cls} ${st[key] === c ? "sel" : ""}" data-set="${key}" data-val="${esc(c)}" style="background:${esc(c)}" aria-label="${esc(c)}"></button>`).join("");
  const seg = (obj, key, label = (v) => v) => `<div class="seg">${Object.entries(obj).map(([k, v]) => `<button data-set="${key}" data-val="${k}" class="${st[key] === k ? "sel" : ""}">${label(v, k)}</button>`).join("")}</div>`;
  const drawControls = () => {
    $("#dz-controls", el).innerHTML = `
      <div class="field"><span>Designs</span>
        <div class="preset-strip">${notePresetsAll().map((p) => `
          <button class="preset-tile ${activePreset === p.id ? "sel" : ""}" data-preset="${esc(p.id)}" title="${esc(p.name)}">
            <div class="preset-mini">${noteCardHTML({ ...p.style, size: "m" }, "yum!")}</div>
            <span class="preset-name">${p.mine ? "★ " : ""}${esc(p.name)}</span>
            ${p.mine ? `<span class="preset-del" data-delpreset="${esc(p.id)}" aria-label="Delete design">✕</span>` : ""}
          </button>`).join("")}
        </div>
      </div>
      <div class="field"><span>Paper</span><div class="paper-grid">${Object.entries(NOTE_PAPERS).map(([k, v]) => `
        <button class="paper-tile ${st.paper === k ? "sel" : ""}" data-set="paper" data-val="${k}">
          <div class="paper-mini">${noteCardHTML({ ...st, paper: k, deco: "none", sticker: "", tilt: false, size: "s" }, " ")}</div><span>${v}</span></button>`).join("")}</div></div>
      <div class="field"><span>Paper color</span><div class="pick-grid">${sw(NOTE_BGS, "bg")}<label class="swatch rainbow" title="Any color"><input type="color" data-color="bg" value="${esc(st.bg)}"></label></div></div>
      <div class="field"><span>Ink color</span><div class="pick-grid">${sw(NOTE_INKS, "ink")}<label class="swatch rainbow" title="Any color"><input type="color" data-color="ink" value="${esc(st.ink)}"></label></div></div>
      <div class="field"><span>Writing</span>${seg(NOTE_FONTS, "font", (v) => `<span style="font-family:${v[1]};font-size:${(1.05 * v[2]).toFixed(2)}rem">Aa</span> ${v[0]}`)}</div>
      <div class="dz-two">
        <div class="field"><span>Size</span>${seg({ s: "Small", m: "Medium", l: "Big" }, "size")}</div>
        <div class="field"><span>Align</span>${seg({ left: "⬅ Left", center: "↔ Center" }, "align")}</div>
      </div>
      <div class="field"><span>Decoration</span>${seg(NOTE_DECOS, "deco")}
        ${st.deco !== "none" && st.deco !== "clip" ? `<div class="pick-grid" style="margin-top:8px">${sw(DECO_COLORS, "decoColor", "swatch sm")}</div>` : ""}</div>
      <div class="field"><span>Sticker</span><div class="pick-grid">${STICKERS.map((e) => `<button class="swatch sticker ${st.sticker === e ? "sel" : ""}" data-set="sticker" data-val="${esc(e)}">${e || "∅"}</button>`).join("")}</div></div>
      <div class="settings-row" style="padding-top:0"><span>Little tilt</span><label class="switch"><input type="checkbox" id="dz-tilt" ${st.tilt ? "checked" : ""}></label></div>
      <div class="save-design">
        <div class="field" style="margin:0"><span>Save this look as my design</span>
          <div class="row"><input class="input grow" id="dz-pname" placeholder="e.g. Sunday brunch" maxlength="24"><button class="btn soft small" id="dz-psave">★ Save</button></div></div>
      </div>`;
  };
  const refresh = (controls = true) => { drawPreview(); if (controls) { const sc = el.scrollTop; drawControls(); el.scrollTop = sc; } };
  refresh();
  el.addEventListener("input", (e) => {
    if (e.target.id === "dz-body") { body = e.target.value; drawPreview(); }
    if (e.target.dataset.color) { st[e.target.dataset.color] = e.target.value; activePreset = null; drawPreview(); }
  });
  el.addEventListener("change", (e) => {
    if (e.target.id === "dz-tilt") { st.tilt = e.target.checked; activePreset = null; drawPreview(); }
    if (e.target.dataset.color) refresh();
  });
  el.addEventListener("click", async (e) => {
    const t = e.target;
    if (t.closest("[data-x]")) return close();
    const dp = t.closest("[data-delpreset]");
    if (dp) {
      e.stopPropagation(); const p = (S.settings.notePresets || []).find((x) => x.id === dp.dataset.delpreset);
      if (p && confirm(`Delete your "${p.name}" design? Notes already using it keep their look.`)) { updateSettings({ notePresets: S.settings.notePresets.filter((x) => x.id !== p.id) }); refresh(); }
      return;
    }
    const pr = t.closest("[data-preset]");
    if (pr) { const p = notePresetsAll().find((x) => x.id === pr.dataset.preset); if (p) { st = { ...NOTE_DEFAULT, ...p.style }; activePreset = p.id; playPop(); refresh(); } return; }
    const set = t.closest("[data-set]");
    if (set) { st[set.dataset.set] = set.dataset.val; activePreset = null; refresh(); return; }
    if (t.closest("#dz-psave")) {
      const name = $("#dz-pname", el).value.trim(); if (!name) { toast("Give your design a name 💕"); $("#dz-pname", el).focus(); return; }
      const p = { id: "u-" + uid(), name, style: { ...st } };
      updateSettings({ notePresets: [...(S.settings.notePresets || []), p] }); activePreset = p.id; toast(`Saved "${name}" to your designs ★`); refresh(); return;
    }
    if (t.closest("#dz-del")) {
      try {
        await S.store.deleteNote(note.id); R.notes = R.notes.filter((n) => n.id !== note.id); close(); drawRecipe(r, true);
        toastUndo("Note moved to Recently deleted", async () => { await S.store.restore("note", note.id); R.notes.push(note); drawRecipe(r, true); });
      } catch { toast("Couldn't delete 😢"); }
      return;
    }
    if (t.closest("#dz-save")) {
      body = $("#dz-body", el).value.trim(); if (!body) { toast("Write a little something first ✍️"); $("#dz-body", el).focus(); return; }
      const btn = t.closest("#dz-save"); btn.disabled = true; btn.textContent = "Saving…";
      local.set("lastNoteStyle", st);
      try {
        if (isNew) { const n = await S.store.addNote({ recipe_id: r.id, body, color: "custom", style: st }); R.notes.push(n); }
        else { const n = await S.store.updateNote(note.id, { body, style: st }); const i = R.notes.findIndex((x) => x.id === note.id); R.notes[i] = n; }
        playPop(); close(); drawRecipe(r, true);
      } catch (err) { console.error(err); toast("Couldn't save the note 😢"); btn.disabled = false; btn.textContent = "Try again"; }
    }
  });
  setTimeout(() => { if (isNew && matchMedia("(min-width: 760px)").matches) $("#dz-body", el)?.focus(); }, 300);
}

/* ---------- voice memos ---------- */
function bars(id, n = 56) { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; const out = []; for (let i = 0; i < n; i++) { h = (h * 1103515245 + 12345) >>> 0; out.push(25 + (h % 75)); } return out; }
function memoHTML(m) {
  return `<div class="memo" data-memo="${esc(m.id)}">
    <button class="play" data-play="${esc(m.id)}" aria-label="Play">${ICON.play}</button>
    <div class="wave">${bars(m.id).map((v) => `<i style="height:${v}%"></i>`).join("")}</div>
    <div class="meta"><span class="hand">${esc(m.caption || "voice memo")}</span>${byLine(m.created_by) ? `<span class="memo-by">${esc(byLine(m.created_by).replace(/^— /, ""))}</span> · ` : ""}${m.duration_sec ? fmtTime(m.duration_sec) + " · " : ""}${esc(timeAgo(m.created_at))}</div>
    <button class="t-btn" data-delmemo="${esc(m.id)}" aria-label="Delete memo" style="width:30px;height:30px;border-radius:50%;opacity:.5">✕</button>
  </div>`;
}
let audioEl = null, audioId = null, audioRAF = 0;
function stopAudio() { if (audioEl) { audioEl.pause(); audioEl = null; } cancelAnimationFrame(audioRAF); audioId = null; }
async function togglePlay(id) {
  const m = R.media.find((x) => x.id === id); if (!m) return;
  const card = $(`[data-memo="${CSS.escape(id)}"]`), btn = card.querySelector(".play"), bs = $$(".wave i", card);
  if (audioId === id && audioEl) { if (audioEl.paused) { audioEl.play(); btn.innerHTML = ICON.pause; } else { audioEl.pause(); btn.innerHTML = ICON.play; } return; }
  stopAudio(); $$(".memo .play").forEach((b) => (b.innerHTML = ICON.play)); $$(".memo .wave i").forEach((i) => i.classList.remove("on"));
  await refreshUrls([m.path]); const url = S.urls[m.path]; if (!url) return toast("Couldn't load memo 😢");
  audioEl = new Audio(url); audioId = id; btn.innerHTML = ICON.pause;
  audioEl.play().catch(() => toast("Couldn't play this memo here 😢"));
  const tick = () => { if (!audioEl) return; const p = audioEl.duration ? audioEl.currentTime / audioEl.duration : 0; bs.forEach((b, i) => b.classList.toggle("on", i / bs.length <= p)); audioRAF = requestAnimationFrame(tick); };
  tick();
  audioEl.onended = () => { btn.innerHTML = ICON.play; bs.forEach((b) => b.classList.remove("on")); stopAudio(); };
}
async function deleteMemo(id, r) {
  const m = R.media.find((x) => x.id === id);
  try {
    stopAudio(); await S.store.deleteMedia(m); R.media = R.media.filter((x) => x.id !== id); drawRecipe(r, true);
    toastUndo("Voice memo moved to Recently deleted", async () => { await S.store.restore("media", m.id); R.media.push(m); drawRecipe(r, true); });
  } catch { toast("Couldn't delete 😢"); }
}
async function startRecording(r) {
  const mime = pickAudioMime();
  if (mime === null || !navigator.mediaDevices?.getUserMedia) return toast("Voice memos aren't supported in this browser 🙈");
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { return toast("Microphone permission is needed for voice memos 🎙️"); }
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const slot = $("#rec-slot"); const t0 = Date.now(); let timer;
  slot.innerHTML = `<div class="recorder"><span class="rec-dot"></span><span class="rec-time">0:00</span><span class="muted grow">recording…</span><button class="btn small" id="rec-stop">Stop</button><button class="btn ghost small" id="rec-cancel">Cancel</button></div>`;
  const stopAll = () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); };
  timer = setInterval(() => { const s = (Date.now() - t0) / 1000; const el = $(".rec-time"); if (el) el.textContent = fmtTime(s); if (s > 300) rec.stop(); }, 250);
  let cancelled = false;
  rec.onstop = () => {
    stopAll(); if (cancelled) return drawRecipe(r, true);
    const dur = (Date.now() - t0) / 1000; const type = (rec.mimeType || mime || "audio/webm").split(";")[0];
    const blob = new Blob(chunks, { type });
    slot.innerHTML = `<div class="recorder" style="flex-wrap:wrap"><span>🎧</span><input class="input grow" id="memo-name" placeholder="name it (optional)… e.g. mom's tip" style="min-width:140px"><button class="btn small" id="memo-save">Save</button><button class="btn ghost small" id="memo-discard">Discard</button></div>`;
    $("#memo-name").focus();
    $("#memo-discard").onclick = () => drawRecipe(r, true);
    $("#memo-save").onclick = async () => {
      const caption = $("#memo-name").value.trim(); $("#memo-save").disabled = true; $("#memo-save").textContent = "Saving…";
      try { const m = await S.store.addMedia(r.id, "voice", blob, { caption, duration_sec: Math.round(dur) }); R.media.push(m); toast("Voice memo saved 🎙️💕"); drawRecipe(r, true); }
      catch (e) { console.error(e); toast("Couldn't save memo 😢"); drawRecipe(r, true); }
    };
  };
  $("#rec-stop").onclick = () => rec.stop();
  $("#rec-cancel").onclick = () => { cancelled = true; rec.stop(); };
  rec.start(250);
}

/* ---------- lightbox ---------- */
function openLightbox(m, r) {
  if (!m) return;
  const lb = document.createElement("div"); lb.className = "lightbox";
  lb.innerHTML = `<div><img src="${esc(S.urls[m.path] || "")}" alt=""><div class="lb-cap">${esc(m.caption || "")}</div></div>
    <div class="lb-bar"><button class="btn soft small" data-a="cap">✏️ Caption</button><button class="btn soft small" data-a="cover">⭐ Make cover</button><button class="btn danger small" data-a="del">🗑 Delete</button><button class="btn small" data-a="close">Close</button></div>`;
  document.body.appendChild(lb);
  const close = () => lb.remove();
  lb.onclick = async (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (!a) { if (e.target === lb) close(); return; }
    if (a === "close") return close();
    if (a === "cap") { const c = prompt("Caption for this photo:", m.caption || ""); if (c == null) return; try { await S.store.updateMedia(m.id, { caption: c }); m.caption = c; close(); drawRecipe(r, true); } catch { toast("Couldn't save 😢"); } }
    if (a === "cover") { try { r.cover_path = m.path; Object.assign(r, await S.store.saveRecipe({ ...r })); toast("New cover photo ⭐"); close(); drawRecipe(r, true); } catch { toast("Couldn't save 😢"); } }
    if (a === "del") {
      try {
        if (r.cover_path === m.path) { r.cover_path = null; Object.assign(r, await S.store.saveRecipe({ ...r })); }
        await S.store.deleteMedia(m); R.media = R.media.filter((x) => x.id !== m.id); close(); drawRecipe(r, true);
        toastUndo("Photo moved to Recently deleted", async () => { await S.store.restore("media", m.id); R.media.push(m); drawRecipe(r, true); });
      } catch { toast("Couldn't delete 😢"); }
    }
  };
}

/* ============================================================
   COOK MODE
   ============================================================ */
let cook = null;
async function openCook(id) {
  const r = recipeById(id); if (!r) return;
  const steps = r.steps || []; const f = (S.viewServ[r.id] ?? r.servings ?? 1) / (r.servings || 1);
  const el = document.createElement("div"); el.className = "cook"; document.body.appendChild(el);
  cook = { el, i: 0, r, lock: null };
  try { cook.lock = await navigator.wakeLock?.request("screen"); } catch {}
  const total = steps.length + 1;
  const draw = () => {
    const i = cook.i, s = steps[i - 1]; const mins = s && (s.timer_min || detectMinutes(s.text));
    el.innerHTML = `
      <div><div class="cook-top"><button class="icon-btn" data-c="x" aria-label="Close">✕</button><h2>${esc(r.emoji || "")} ${esc(r.title)}</h2><span class="chip">${i}/${steps.length}</span></div>
      <div class="cook-progress">${Array.from({ length: total }, (_, k) => `<i class="${k <= i ? "on" : ""}"></i>`).join("")}</div></div>
      <div class="cook-body"><div class="cook-card">
        ${i === 0 ? `<div class="n">first, gather everything ✨</div>
          <ul class="ing-list cook-ings">${(r.ingredients || []).map((g, k) => `<li data-ci="${k}"><span class="tick">✓</span><span class="txt"><b>${esc([scaleQty(g.qty, f), g.unit].filter(Boolean).join(" "))}</b> ${esc(g.name)}</span></li>`).join("")}</ul>`
        : `<div class="n">step ${i}</div><div class="txt">${esc(s.text)}</div>${mins ? `<button class="btn" data-c="timer">⏱ Start "${esc(timerName(s))}" · ${fmtNum(mins)} min</button>` : ""}`}
      </div></div>
      <div class="cook-nav"><button class="btn soft" data-c="prev" ${i === 0 ? "disabled style='opacity:.4'" : ""}>‹ Back</button>
        ${i < steps.length ? `<button class="btn" data-c="next">Next ›</button>` : `<button class="btn" data-c="x">All done! 🎉</button>`}</div>`;
  };
  draw();
  el.onclick = (e) => {
    const c = e.target.closest("[data-c]")?.dataset.c; const ci = e.target.closest("[data-ci]");
    if (ci) { ci.classList.toggle("done"); return; }
    if (c === "x") return go(`#/r/${r.id}`);
    if (c === "next" && cook.i < steps.length) { cook.i++; playFlutter(); draw(); }
    if (c === "prev" && cook.i > 0) { cook.i--; draw(); }
    if (c === "timer") { const s = steps[cook.i - 1]; addTimer(`${timerName(s)} · ${r.title}`, s.timer_min || detectMinutes(s.text)); }
  };
  let sx = null;
  el.addEventListener("pointerdown", (e) => (sx = e.clientX));
  el.addEventListener("pointerup", (e) => { if (sx == null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 70) { if (dx < 0 && cook.i < steps.length) { cook.i++; playFlutter(); draw(); } if (dx > 0 && cook.i > 0) { cook.i--; draw(); } } });
  cook.onVis = async () => { if (document.visibilityState === "visible" && cook) try { cook.lock = await navigator.wakeLock?.request("screen"); } catch {} };
  document.addEventListener("visibilitychange", cook.onVis);
}
function closeCook() {
  if (!cook) return; try { cook.lock?.release(); } catch {}
  document.removeEventListener("visibilitychange", cook.onVis); cook.el.remove(); cook = null;
}

/* ============================================================
   TIMERS
   ============================================================ */
let timers = local.get("timers", []);
function saveTimers() { local.set("timers", timers); }
function addTimer(label, minutes) {
  if (!minutes) return; ac();
  timers.push({ id: uid(), label, total: minutes * 60, end: Date.now() + minutes * 60000, paused: null, done: false });
  saveTimers(); toast(`⏱ ${fmtNum(minutes)} min timer started`); drawTimers();
}
function drawTimers() {
  const box = $("#timers"); if (!box) return;
  const now = Date.now();
  box.innerHTML = timers.map((t) => {
    const left = t.paused != null ? t.paused : Math.max(0, (t.end - now) / 1000);
    const p = t.done ? 1 : 1 - left / t.total, C = 2 * Math.PI * 17;
    return `<div class="timer ${t.done ? "done" : ""}" data-t="${esc(t.id)}">
      <div class="ring"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="none" stroke="${t.done ? "rgba(255,255,255,.4)" : "var(--chip)"}" stroke-width="4"/><circle cx="20" cy="20" r="17" fill="none" stroke="${t.done ? "#fff" : "var(--accent)"}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - p)}"/></svg>${t.done ? "🔔" : "⏱"}</div>
      <div><div class="t-time">${t.done ? "Ready!" : fmtTime(left)}</div><div class="t-label" data-tren="${esc(t.id)}" title="Tap to rename">${esc(t.label)} ✎</div></div>
      ${t.done ? "" : `<button class="t-btn" data-tp="${esc(t.id)}" aria-label="Pause">${t.paused != null ? "▶" : "❚❚"}</button><button class="t-btn" data-tplus="${esc(t.id)}" aria-label="Add a minute">+1</button>`}
      <button class="t-btn" data-tx="${esc(t.id)}" aria-label="Dismiss">✕</button></div>`;
  }).join("");
}
setInterval(() => {
  if (!timers.length) return;
  const now = Date.now(); let changed = false;
  for (const t of timers) if (!t.done && t.paused == null && t.end <= now) {
    t.done = true; changed = true; playChime(); navigator.vibrate?.([300, 120, 300, 120, 300]); toast(`🔔 ${t.label} — time's up!`, 5000);
    try { if (document.hidden && "Notification" in window && Notification.permission === "granted") new Notification("Timer done 🔔", { body: t.label }); } catch {}
  }
  if (changed) saveTimers(); drawTimers();
}, 500);
document.addEventListener("click", (e) => {
  const rn = e.target.closest("[data-tren]");
  if (rn) { const t = timers.find((y) => y.id === rn.dataset.tren); if (!t) return; const v = prompt("Name this timer", t.label); if (v != null && v.trim()) { t.label = v.trim(); saveTimers(); drawTimers(); } return; }
  const x = e.target.closest("[data-tx]"), p = e.target.closest("[data-tp]"), pl = e.target.closest("[data-tplus]");
  if (!x && !p && !pl) return;
  const id = (x || p || pl).dataset.tx || (x || p || pl).dataset.tp || (x || p || pl).dataset.tplus;
  const t = timers.find((y) => y.id === id); if (!t) return;
  if (x) timers = timers.filter((y) => y.id !== id);
  if (p) { if (t.paused != null) { t.end = Date.now() + t.paused * 1000; t.paused = null; } else t.paused = Math.max(0, (t.end - Date.now()) / 1000); }
  if (pl) { if (t.paused != null) t.paused += 60; else t.end += 60000; t.total += 60; }
  saveTimers(); drawTimers();
});

/* ============================================================
   SHEETS
   ============================================================ */
function sheet(html, { onClose } = {}) {
  const back = document.createElement("div"); back.className = "sheet-back";
  back.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  document.body.appendChild(back); document.body.style.overflow = "hidden";
  const close = () => { back.remove(); document.body.style.overflow = ""; document.removeEventListener("keydown", onKey); onClose?.(); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  back.addEventListener("mousedown", (e) => { if (e.target === back) close(); });
  return { el: back.firstElementChild, close };
}

/* ============================================================
   BOOK WRITER — write a recipe like on paper, get a flip card
   ============================================================ */
const EMOJI_RE = /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*)\s*/u;
const HEAD = {
  ingredients: /^(ingredients?|ingrediants?|what you('ll)? need|you('ll)? need|shopping( list)?|for the [a-z ]+)$/i,
  steps: /^(steps?|method|directions?|instructions?|how to( make it)?|preparation|recipe)$/i,
  notes: /^(notes?|tips?|story|about)$/i
};
const cleanHead = (l) => l.replace(EMOJI_RE, "").replace(/[:：\-–—~*_#]+$/g, "").replace(/^[\s\-–—~*_#]+/, "").trim();
function parseMinutes(str) {
  const m = String(str).match(/(\d+(?:[.,]\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes)\b/i);
  if (!m) return null; const n = parseFloat(m[1].replace(",", ".")); return /^h/i.test(m[2]) ? Math.round(n * 60) : Math.round(n);
}
function parseMetaLine(line, out) {
  const l = line.toLowerCase();
  const short = line.split(/\s+/).length <= 12;
  const isMeta = short && /^(serves|servings|makes|for \d|portions|prep|cook|bake|time|total)\b/i.test(line) || (short && /[·|•]/.test(line) && /(serves|prep|cook|min|hour)/i.test(line));
  if (!isMeta) return false;
  line.split(/[·|•,;]/).forEach((part) => {
    const p = part.trim();
    let m;
    if ((m = p.match(/(serves|servings|makes|portions|for)\s*:?\s*(\d+)/i))) out.servings = +m[2];
    else if (/^prep/i.test(p)) { const v = parseMinutes(p); if (v != null) out.prep_min = v; }
    else if (/^(cook|bake)/i.test(p)) { const v = parseMinutes(p); if (v != null) out.cook_min = v; }
    else if (/^(time|total)/i.test(p)) { const v = parseMinutes(p); if (v != null && !out.cook_min) out.cook_min = v; }
  });
  return true;
}
function parseBookText(text) {
  const out = { title: "", emoji: "", description: "", servings: null, prep_min: 0, cook_min: 0, tags: [], ingredients: [], steps: [] };
  const lines = String(text || "").split(/\r?\n/);
  let state = "title", desc = [];
  for (let raw of lines) {
    const line = raw.trim(); if (!line) continue;
    if (state === "title") {
      const em = line.match(EMOJI_RE); if (em) out.emoji = em[1];
      out.title = line.replace(EMOJI_RE, "").replace(/^#+\s*/, "").trim(); state = "desc"; continue;
    }
    const h = cleanHead(line);
    if (HEAD.ingredients.test(h)) { state = "ingredients"; continue; }
    if (HEAD.steps.test(h)) { state = "steps"; continue; }
    if (HEAD.notes.test(h)) { state = "notes"; continue; }
    if (/^(#[\p{L}\p{N}_-]+\s*)+$/u.test(line)) { out.tags.push(...line.match(/#[\p{L}\p{N}_-]+/gu).map((t) => t.slice(1))); continue; }
    if (state !== "steps" && parseMetaLine(line, out)) continue;
    const numbered = line.match(/^(?:step\s*)?(\d{1,2})\s*[.)\]:-]\s+(.*)$/i);
    const bullet = /^[-•*◦▪]\s+/.test(line);
    const startsQty = /^((\d+\s+)?\d+\/\d+|\d*[.,]?\d+|[½⅓⅔¼¾⅛])(\s|[a-z]{1,4}\b)/i.test(line);
    if (state === "desc" || state === "notes") {
      if (startsQty || (bullet && state === "desc")) state = "ingredients";
      else if (numbered) state = "steps";
      else { desc.push(line); continue; }
    }
    if (state === "ingredients" && numbered && !startsQty) state = "steps";
    if (state === "ingredients") { const ing = parseIngLine(line); if (ing && (ing.name || ing.qty)) out.ingredients.push(ing); continue; }
    if (state === "steps") {
      let t = numbered ? numbered[2] : line.replace(/^[-•*◦▪]\s+/, "");
      let timer = null; const tm = t.match(/\(\s*⏱\s*([^)]+)\)\s*$/);
      let label = "";
      if (tm) {
        timer = (parseMinutes(tm[1]) ?? parseFloat(tm[1])) || null;
        label = tm[1].replace(/^\s*[\d.,]+\s*(?:minutes|minute|mins|min|hours|hour|hrs|hr|h|m)?\s*/i, "").replace(/^[–—·|:,\-]\s*/, "").trim();
        t = t.replace(tm[0], "").trim();
      }
      if (t) out.steps.push(label ? { text: t, timer_min: timer, timer_label: label } : { text: t, timer_min: timer });
    }
  }
  out.description = desc.join("\n");
  return out;
}
function recipeToText(r) {
  const L = [];
  L.push(`${r.emoji ? r.emoji + " " : ""}${r.title || ""}`);
  if (r.description) L.push(r.description);
  const meta = [];
  if (r.servings) meta.push(`Serves ${r.servings}`);
  if (r.prep_min) meta.push(`Prep ${r.prep_min} min`);
  if (r.cook_min) meta.push(`Cook ${r.cook_min} min`);
  if (meta.length) { L.push(""); L.push(meta.join(" · ")); }
  if ((r.tags || []).length) L.push(r.tags.map((t) => "#" + t.replace(/\s+/g, "-")).join(" "));
  const ings = (r.ingredients || []).filter((i) => i.name || i.qty);
  if (ings.length) { L.push(""); L.push("Ingredients"); ings.forEach((i) => L.push([i.qty, i.unit, i.name].filter(Boolean).join(" "))); }
  const steps = (r.steps || []).filter((s) => s.text);
  if (steps.length) {
    L.push(""); L.push("Steps");
    steps.forEach((s, k) => L.push(`${k + 1}. ${s.text}${s.timer_min && (s.timer_label || !detectMinutes(s.text)) ? ` (⏱ ${fmtNum(s.timer_min)} min${s.timer_label ? " · " + s.timer_label : ""})` : ""}`));
  }
  return L.join("\n");
}
const BOOK_EXAMPLE = `🍓 Strawberry Pancakes
fluffy sunday pancakes for two

Serves 2 · Prep 10 min · Cook 15 min

Ingredients
1 1/2 cups flour
2 eggs
1 tbsp honey
a handful of strawberries

Steps
1. Whisk everything together
2. Rest the batter for 5 minutes
3. Cook on a buttered pan until golden 💕`;

function openBookWriter(r, draft, carriedBlob) {
  const base = r ? JSON.parse(JSON.stringify(r)) : { title: "", emoji: "", description: "", jar_id: (jarById(S.section) ? S.section : (S.jars[0]?.id || null)), tags: [], prep_min: 0, cook_min: 0, servings: 2, ingredients: [], steps: [], cover_path: null, favorite: false, kw_edits: {} };
  if (draft) Object.assign(base, { jar_id: draft.jar_id, cover_path: draft.cover_path, kw_edits: draft.kw_edits || base.kw_edits || {} });
  const draftKey = "bookDraft:" + (r?.id || "new");
  let text = draft ? recipeToText(draft) : r ? recipeToText(r) : local.get(draftKey, "");
  let coverBlob = carriedBlob || null, coverPreview = coverBlob ? URL.createObjectURL(coverBlob) : (base.cover_path ? S.urls[base.cover_path] : null);
  let font = local.get("bwFont", "hand");
  local.set("editorMode", "book");

  const el = document.createElement("div"); el.className = "bookw"; document.body.appendChild(el); document.body.style.overflow = "hidden";
  el.innerHTML = `
    <div class="bw-top">
      <button class="icon-btn" data-bw="close" aria-label="Close">✕</button>
      <div class="bw-title">${r ? "Editing" : "Writing"} in the book ✍️</div>
      <span class="grow-sp"></span>
      <button class="icon-btn" data-bw="timer" aria-label="Kitchen timer">${TIMER_ICON}</button>
      <button class="btn soft small bw-form" data-bw="form" title="Use the form instead">📋 Form</button>
      <button class="btn small" data-bw="save">${r ? "Save" : "Add to book"} 📖</button>
    </div>
    <div class="bw-spread" id="bw-spread">
      <section class="bpage bpage-write">
        <div class="bw-headrow">
          <button class="bw-photo" data-bw="photo" aria-label="Add a photo">${coverPreview ? `<img src="${esc(coverPreview)}" alt="">` : `<span>📷</span><small>photo</small>`}</button>
          <div class="bw-headcol"><div class="bw-sub" style="margin:0 0 4px">📑 section</div><div class="bw-jars" id="bw-jars"></div></div>
        </div>
        <div class="bw-textwrap">
          <textarea class="bw-text font-${font}" id="bw-text" spellcheck="true" autocapitalize="sentences" placeholder="${esc(BOOK_EXAMPLE)}">${esc(text)}</textarea>
          <div class="bw-pins" aria-hidden="false"><div class="bw-pins-inner" id="bw-pins"></div></div>
          <div class="bw-mirror" id="bw-mirror" aria-hidden="true"></div>
        </div>
        <div class="bw-tabs-wrap">
          <div class="bw-panel" id="bw-panel"></div>
          <div class="bw-tabs" role="tablist">
            <button data-tab="write" class="sel" role="tab">✍️<span>Write</span></button>
            <button data-tab="timer" role="tab">⏱<span>Timer</span><i id="tc-timer"></i></button>
            <button data-tab="note" role="tab">📝<span>Note</span><i id="tc-note"></i></button>
            <button data-tab="voice" role="tab">🎙️<span>Voice</span><i id="tc-voice"></i></button>
            <button data-tab="photo" role="tab">📷<span>Photos</span><i id="tc-photo"></i></button>
          </div>
        </div>
      </section>
      <section class="bpage bpage-preview">
        <div class="hand bw-arrow">it becomes this card →</div>
        <div class="bw-card" id="bw-card"></div>
        <div class="bw-found" id="bw-found"></div>
        <div id="bw-kws"></div>
        <div id="bw-timers" class="bw-timers"></div>
        <div id="bw-pending"></div>
        <div class="bw-tip muted">Tip: first line is the name. Lines with amounts become ingredients, numbered lines become steps, and any step with minutes gets a timer. Write "Serves 4 · Prep 10 min" for times.</div>
      </section>
    </div>
    <div class="bw-bottom"><button class="btn soft" data-bw="flip" id="bw-flipbtn">👀 See the card</button></div>`;

  const ta = $("#bw-text", el);
  let parsed = parseBookText(text), flipTimer, autoFlip = true;
  const drawJars = () => {
    $("#bw-jars", el).innerHTML = S.jars.map((j) => `<button class="bw-jar ${base.jar_id === j.id ? "sel" : ""}" data-wsec="${esc(j.id)}" style="--jc:${esc(j.color || "var(--chip)")}">${esc(j.emoji)} ${esc(j.name)}</button>`).join("")
      + `<button class="bw-jar ${!base.jar_id ? "sel" : ""}" data-wsec="">📎 none</button>`;
  };
  const preview = () => {
    parsed = parseBookText(ta.value);
    const temp = { ...base, ...parsed, id: "preview", title: parsed.title || "Your recipe name", emoji: parsed.emoji || base.emoji || "🍳", servings: parsed.servings || base.servings || 2, cover_path: null };
    const jar = jarById(base.jar_id);
    const box = $("#bw-card", el);
    const wasFlipped = box.querySelector(".card")?.classList.contains("flipped");
    box.innerHTML = cardHTML(temp);
    const card = box.querySelector(".card"); card.classList.toggle("flipped", !!wasFlipped);
    if (coverPreview) { const ph = card.querySelector(".card-photo"); ph.querySelector(".emoji")?.remove(); const im = document.createElement("img"); im.src = coverPreview; im.alt = ""; ph.prepend(im); }
    card.querySelectorAll("button").forEach((b) => (b.tabIndex = -1));
    const total = (parsed.prep_min || 0) + (parsed.cook_min || 0);
    $("#bw-found", el).innerHTML = [
      parsed.title ? `<span class="chip">✓ name</span>` : `<span class="chip warn">✗ name (first line)</span>`,
      `<span class="chip ${parsed.ingredients.length ? "" : "warn"}">🧂 ${parsed.ingredients.length} ingredient${parsed.ingredients.length === 1 ? "" : "s"}</span>`,
      `<span class="chip ${parsed.steps.length ? "" : "warn"}">👣 ${parsed.steps.length} step${parsed.steps.length === 1 ? "" : "s"}</span>`,
      parsed.servings ? `<span class="chip">🍽 serves ${parsed.servings}</span>` : "",
      total ? `<span class="chip">⏱ ${total} min</span>` : "",
      parsed.tags.length ? `<span class="chip">#${parsed.tags.map(esc).join(" #")}</span>` : ""
    ].join("");
    const kwr = { ...parsed, kw_edits: base.kw_edits || {} };
    $("#bw-kws", el).innerHTML = parsed.ingredients.length || (base.kw_edits?.add || []).length ? `<div class="bw-sub">🔎 key ingredients · tap ✎ to fix, ✕ to remove</div><div class="kw-row center">${kwEditorHTML(kwr, true)}</div>` : "";
    const tms = parsed.steps.map((st, k) => ({ k, m: st.timer_min || detectMinutes(st.text), t: timerName(st) })).filter((x) => x.m);
    $("#bw-timers", el).innerHTML = tms.length ? `<div class="bw-sub">⏱ timers it found</div>${tms.map((x) => `<button class="bw-timer" data-tstart="${x.k}"><b>${fmtNum(x.m)} min</b><span>“${esc(x.t)}” · step ${x.k + 1}</span><i>start ▸</i></button>`).join("")}` : "";
  };
  drawJars(); preview();
  // gently flip the preview card back and forth so both sides are visible
  flipTimer = setInterval(() => { if (!autoFlip) return; const c = $("#bw-card .card", el); if (c) c.classList.toggle("flipped"); }, 3800);
  $("#bw-card", el).addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); autoFlip = false; $("#bw-card .card", el)?.classList.toggle("flipped"); }, true);

  let saveDraftT;
  ta.addEventListener("input", () => { preview(); if (!r) { clearTimeout(saveDraftT); saveDraftT = setTimeout(() => local.set(draftKey, ta.value), 400); } });
  const insert = (snippet) => {
    const v = ta.value, pos = ta.selectionStart ?? v.length;
    const before = v.slice(0, pos), after = v.slice(pos);
    const pre = before && !before.endsWith("\n") ? (snippet.startsWith("\n") ? "" : "\n") : "";
    ta.value = before + pre + snippet + after; const c = (before + pre + snippet).length;
    ta.focus(); ta.setSelectionRange(c, c); preview(); if (!r) local.set(draftKey, ta.value);
  };
  /* ---- journal tabs: write / timer / note / voice / photos ---- */
  const pending = { notes: [], memos: [], photos: [] };
  let tabDial = null, tabDialInit = 10;
  let tab = "write", noteStyleSel = { ...NOTE_DEFAULT, ...local.get("lastNoteStyle", {}) }, rec = null;
  const lineBounds = () => {
    const v = ta.value, pos = ta.selectionStart ?? v.length;
    const start = v.lastIndexOf("\n", pos - 1) + 1; let end = v.indexOf("\n", pos); if (end < 0) end = v.length;
    return { start, end, text: v.slice(start, end) };
  };
  const TAG_RE = /\s*\(\s*⏱[^)]*\)\s*$/;
  const setLineTimer = (m) => {
    const { start, end, text } = lineBounds();
    const clean = text.replace(TAG_RE, "");
    if (m && !clean.trim()) { toast("Put the cursor on a step line first ✍️"); return; }
    const nm = ($("#bp-tname", el)?.value || "").trim().replace(/[()]/g, "");
    const auto = shortStep(clean.replace(/^\s*(?:step\s*)?\d{1,2}\s*[.)\]:-]\s+/i, ""));
    const line = clean + (m ? ` (⏱ ${fmtNum(m)} min${nm && nm !== auto ? " · " + nm : ""})` : "");
    ta.value = ta.value.slice(0, start) + line + ta.value.slice(end);
    const c = start + line.length; ta.focus(); ta.setSelectionRange(c, c);
    preview(); if (!r) local.set(draftKey, ta.value); drawPanel(); drawPins(); playPop();
    toast(m ? `⏱ ${fmtNum(m)} min timer added to that step` : "Timer removed");
  };
  const drawCounts = () => {
    const tl = (ta.value.match(/\(\s*⏱/g) || []).length;
    const set = (id, n) => { const i = $("#" + id, el); if (i) { i.textContent = n || ""; i.classList.toggle("on", !!n); } };
    set("tc-timer", tl); set("tc-note", pending.notes.length); set("tc-voice", pending.memos.length); set("tc-photo", pending.photos.length);
    const parts = [pending.notes.length && `📝 ${pending.notes.length} note${pending.notes.length > 1 ? "s" : ""}`, pending.memos.length && `🎙️ ${pending.memos.length} voice memo${pending.memos.length > 1 ? "s" : ""}`, pending.photos.length && `📷 ${pending.photos.length} photo${pending.photos.length > 1 ? "s" : ""}`].filter(Boolean);
    const pe = $("#bw-pending", el); if (pe) pe.innerHTML = parts.length ? `<div class="bw-sub">📎 saved with the recipe</div><div class="kw-row center">${parts.map((x) => `<span class="kw">${x}</span>`).join("")}</div>` : "";
  };
  const drawPanel = () => {
    $$(".bw-tabs [data-tab]", el).forEach((b) => b.classList.toggle("sel", b.dataset.tab === tab));
    const P = $("#bw-panel", el); let h = "";
    if (tab === "write") h = `<div class="bw-helpers">
        <button data-ins="ingredients">＋ Ingredients</button><button data-ins="steps">＋ Steps</button><button data-ins="serves">＋ Serves</button><button data-ins="time">＋ Time</button><button data-ins="tag">＋ #tag</button>
        <button data-bw="font" class="bw-font" title="Change writing">Aa</button></div>`;
    if (tab === "timer") {
      const { text } = lineBounds(); const has = text.match(/\(\s*⏱\s*([^)]*)\)/);
      const shown = text.replace(TAG_RE, "").trim();
      const lineTxt = shown.replace(/^\s*(?:step\s*)?\d{1,2}\s*[.)\]:-]\s+/i, "");
      const curLabel = has ? has[1].replace(/^\s*[\d.,]+\s*(?:minutes|minute|mins|min|hours|hour|hrs|hr|h|m)?\s*/i, "").replace(/^[–—·|:,\-]\s*/, "").trim() : "";
      const nameVal = curLabel || (lineTxt ? shortStep(lineTxt) : "");
      h = `<div class="bp-name"><span>🏷️ name</span><input class="input" id="bp-tname" maxlength="30" placeholder="e.g. pasta water, dough resting" value="${esc(nameVal)}"></div>
        <div class="bp-timer">
          <div id="bp-dial" class="bp-dial"></div>
          <div class="bp-tside">
            <div class="bp-line">${shown ? `on: <b>${esc(shown.slice(0, 60))}${shown.length > 60 ? "…" : ""}</b>` : `<span class="muted">tap a step line in the page first</span>`}${has ? ` <span class="kw have">⏱ ${esc(has[1])}</span>` : ""}</div>
            <button class="btn small" data-tapply>⏱ ${has ? "Update" : "Put on"} this step</button>
            <div class="row wrap">${has ? `<button class="btn ghost small" data-settimer="0">✕ remove</button>` : ""}<button class="btn ghost small" data-tnow>▶ start it now</button></div>
          </div>
        </div>`;
      tabDialInit = (has && (parseMinutes(has[1]) ?? parseFloat(has[1]))) || detectMinutes(lineTxt) || 10;
    }
    if (tab === "note") {
      const pres = notePresetsAll().slice(0, 12);
      h = `<div class="preset-strip compact">${pres.map((p) => `<button class="preset-tile ${JSON.stringify(p.style) === JSON.stringify(noteStyleSel) ? "sel" : ""}" data-npreset="${esc(p.id)}" title="${esc(p.name)}"><div class="preset-mini">${noteCardHTML({ ...p.style, size: "m" }, "yum!")}</div></button>`).join("")}</div>
        <div class="row" style="align-items:flex-end;gap:8px"><textarea class="input grow" id="bp-note" rows="2" placeholder="a little note… e.g. less sugar next time"></textarea><button class="btn small" id="bp-note-add">📌 Pin</button></div>
        ${pending.notes.length ? `<div class="bp-list">${pending.notes.map((n, k) => `<div class="bp-mini-note">${noteCardHTML({ ...n.style, size: "s", tilt: false }, n.body)}<button class="bp-x" data-pdel="notes:${k}" aria-label="Remove">✕</button></div>`).join("")}</div>` : ""}
        ${r && R.id === r.id && R.notes.length ? `<div class="muted bp-small">This recipe already has ${R.notes.length} note${R.notes.length > 1 ? "s" : ""}. Open the recipe to edit them.</div>` : ""}`;
    }
    if (tab === "voice") {
      h = rec ? `<div class="recorder"><span class="rec-dot"></span><span class="rec-time" id="bp-rec-time">0:00</span><span class="muted grow">recording…</span><button class="btn small" id="bp-rec-stop">Stop</button><button class="btn ghost small" id="bp-rec-cancel">Cancel</button></div>`
        : `<button class="btn soft" id="bp-rec">🎙️ Record a voice memo</button>`;
      h += pending.memos.length ? `<div class="bp-list col">${pending.memos.map((m, k) => `<div class="bp-memo"><button class="play" data-pplay="${k}" aria-label="Play">${ICON.play}</button><span class="hand grow">${esc(m.caption || "voice memo")}</span><span class="muted">${fmtTime(m.duration)}</span><button class="bp-x" data-pdel="memos:${k}" aria-label="Remove">✕</button></div>`).join("")}</div>` : "";
    }
    if (tab === "photo") {
      h = `<div class="bp-list">${pending.photos.map((ph, k) => `<div class="bp-photo"><img src="${esc(ph.url)}" alt=""><button class="bp-x" data-pdel="photos:${k}" aria-label="Remove">✕</button></div>`).join("")}<button class="add-tile bp-add" id="bp-photo-add"><div><span>＋</span>photos</div></button></div>
        <div class="muted bp-small">${!coverPreview && !base.cover_path ? "The first photo becomes the cover. " : ""}They're added to the recipe's photo album when you save.</div>`;
    }
    P.innerHTML = h; drawCounts();
    if (tab === "timer") tabDial = createDial($("#bp-dial", el), { value: tabDialInit });
  };
  const pickFiles = () => new Promise((res) => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.multiple = true; i.onchange = () => res([...i.files]); i.click(); });
  const startRec = async () => {
    const mime = pickAudioMime();
    if (mime === null || !navigator.mediaDevices?.getUserMedia) return toast("Voice memos aren't supported in this browser 🙈");
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return toast("Microphone permission is needed 🎙️"); }
    const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined), chunks = [], t0 = Date.now();
    rec = { mr, stream, cancelled: false };
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.tick = setInterval(() => { const s = (Date.now() - t0) / 1000; const te = $("#bp-rec-time", el); if (te) te.textContent = fmtTime(s); if (s > 300) mr.stop(); }, 250);
    mr.onstop = () => {
      clearInterval(rec.tick); stream.getTracks().forEach((t) => t.stop()); const cancelled = rec.cancelled; rec = null;
      if (cancelled) return drawPanel();
      const blob = new Blob(chunks, { type: (mr.mimeType || mime || "audio/webm").split(";")[0] });
      const caption = prompt("Name this voice memo (optional)", "") || "";
      pending.memos.push({ blob, caption, duration: Math.round((Date.now() - t0) / 1000), url: URL.createObjectURL(blob) });
      drawPanel(); toast("Voice memo added 🎙️");
    };
    mr.start(250); drawPanel();
  };
  let tabAudio = null;
  el.addEventListener("click", async (e) => {
    const t = e.target;
    const tb = t.closest("[data-tab]"); if (tb) { tab = tb.dataset.tab; drawPanel(); return; }
    const st = t.closest("[data-settimer]"); if (st) return setLineTimer(+st.dataset.settimer);
    if (t.closest("[data-tapply]")) return setLineTimer(tabDial.value);
    if (t.closest("[data-tnow]")) { const nm = ($("#bp-tname", el)?.value || "").trim() || "Timer"; return addTimer(`${nm} · ${parsed.title || "Recipe"}`, tabDial.value); }
    const np = t.closest("[data-npreset]"); if (np) { const p = notePresetsAll().find((x) => x.id === np.dataset.npreset); if (p) { noteStyleSel = { ...NOTE_DEFAULT, ...p.style }; drawPanel(); } return; }
    if (t.closest("#bp-note-add")) { const b = $("#bp-note", el).value.trim(); if (!b) return toast("Write a little note first ✍️"); pending.notes.push({ body: b, style: { ...noteStyleSel } }); local.set("lastNoteStyle", noteStyleSel); playPop(); drawPanel(); return; }
    if (t.closest("#bp-rec")) return startRec();
    if (t.closest("#bp-rec-stop")) return rec?.mr.stop();
    if (t.closest("#bp-rec-cancel")) { if (rec) { rec.cancelled = true; rec.mr.stop(); } return; }
    const pp = t.closest("[data-pplay]"); if (pp) { const m = pending.memos[+pp.dataset.pplay]; tabAudio?.pause(); tabAudio = new Audio(m.url); tabAudio.play().catch(() => {}); return; }
    if (t.closest("#bp-photo-add")) {
      const files = await pickFiles(); if (!files.length) return;
      for (const f of files) { const blob = await compressImage(f); pending.photos.push({ blob, url: URL.createObjectURL(blob) }); }
      if (!coverPreview && !base.cover_path && pending.photos.length) { coverPreview = pending.photos[0].url; $("[data-bw=photo]", el).innerHTML = `<img src="${esc(coverPreview)}" alt="">`; preview(); }
      drawPanel(); return;
    }
    const pd = t.closest("[data-pdel]"); if (pd) { const [kind, k] = pd.dataset.pdel.split(":"); pending[kind].splice(+k, 1); drawPanel(); return; }
  });
  /* ---- timers pinned next to their lines on the page ---- */
  const STEP_RE = /^\s*(?:step\s*)?\d{1,2}\s*[.)\]:-]\s+/i;
  const pinsBox = $("#bw-pins", el), mirror = $("#bw-mirror", el);
  const syncMirror = () => {
    const cs = getComputedStyle(ta);
    ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopWidth", "borderLeftWidth", "boxSizing"].forEach((k) => (mirror.style[k] = cs[k]));
    mirror.style.width = ta.clientWidth + "px";
  };
  const pinInfo = (line) => {
    const tag = line.match(/\(\s*⏱\s*([^)]*)\)\s*$/);
    const body = line.replace(/\s*\(\s*⏱[^)]*\)\s*$/, "").replace(STEP_RE, "");
    if (tag) {
      const m = (parseMinutes(tag[1]) ?? parseFloat(tag[1])) || null;
      const lab = tag[1].replace(/^\s*[\d.,]+\s*(?:minutes|minute|mins|min|hours|hour|hrs|hr|h|m)?\s*/i, "").replace(/^[–—·|:,\-]\s*/, "").trim();
      return m ? { m, name: lab || shortStep(body) } : null;
    }
    if (STEP_RE.test(line)) { const m = detectMinutes(body); if (m) return { m, name: shortStep(body) }; }
    return null;
  };
  let pinRAF = 0;
  const drawPins = () => {
    cancelAnimationFrame(pinRAF);
    pinRAF = requestAnimationFrame(() => {
      syncMirror();
      const lines = ta.value.split("\n");
      mirror.innerHTML = lines.map((l, i) => `<span data-l="${i}"></span>${esc(l)}`).join("\n") + "\n";
      const caret = ta.value.slice(0, ta.selectionStart ?? 0).split("\n").length - 1;
      const title = parseBookText(ta.value).title || "Recipe";
      let html = "";
      lines.forEach((l, i) => {
        const info = pinInfo(l); const focused = document.activeElement === ta && i === caret;
        if (!info && !(focused && STEP_RE.test(l))) return;
        const top = mirror.querySelector(`[data-l="${i}"]`)?.offsetTop ?? 0;
        if (info) {
          const label = `${info.name} · ${title}`, run = timers.find((x) => x.label === label && !x.done);
          const left = run ? (run.paused != null ? run.paused : Math.max(0, (run.end - Date.now()) / 1000)) : 0;
          html += `<button class="pin ${run ? "running" : ""}" style="top:${top}px" data-pin="${i}" title="${esc(info.name)}">⏱ ${run ? fmtTime(left) : fmtNum(info.m) + "m"}</button>`;
        } else html += `<button class="pin ghost" style="top:${top}px" data-pinadd="${i}" title="Add a timer to this step">＋⏱</button>`;
      });
      pinsBox.innerHTML = html; pinsBox.style.transform = `translateY(${-ta.scrollTop}px)`;
    });
  };
  ta.addEventListener("scroll", () => (pinsBox.style.transform = `translateY(${-ta.scrollTop}px)`));
  ["input", "keyup", "click", "focus", "blur"].forEach((ev) => ta.addEventListener(ev, drawPins));
  window.addEventListener("resize", drawPins);
  const pinTick = setInterval(() => { if (timers.some((x) => !x.done)) drawPins(); }, 1000);
  pinsBox.addEventListener("mousedown", (e) => e.preventDefault()); // keep the caret where it is
  pinsBox.addEventListener("click", (e) => {
    const lines = ta.value.split("\n");
    const pa = e.target.closest("[data-pinadd]");
    if (pa) { const i = +pa.dataset.pinadd; const pos = lines.slice(0, i + 1).join("\n").length; ta.focus(); ta.setSelectionRange(pos, pos); tab = "timer"; drawPanel(); return; }
    const pn = e.target.closest("[data-pin]"); if (!pn) return;
    const info = pinInfo(lines[+pn.dataset.pin]); if (!info) return;
    const label = `${info.name} · ${parseBookText(ta.value).title || "Recipe"}`;
    if (timers.find((x) => x.label === label && !x.done)) { toast(`⏱ "${info.name}" is already running`); return; }
    addTimer(label, info.m); drawPins();
  });
  drawPins();
  ["keyup", "click", "select"].forEach((ev) => ta.addEventListener(ev, () => { if (tab === "timer") drawPanel(); }));
  ta.addEventListener("input", drawCounts);
  drawPanel();
  const flushPending = async (saved) => {
    let fails = 0, firstPhoto = null;
    for (const ph of pending.photos) { try { const m = await S.store.addMedia(saved.id, "photo", ph.blob); firstPhoto = firstPhoto || m.path; } catch (e) { fails++; } }
    for (const n of pending.notes) { try { await S.store.addNote({ recipe_id: saved.id, body: n.body, color: "custom", style: n.style }); } catch (e) { fails++; } }
    for (const m of pending.memos) { try { await S.store.addMedia(saved.id, "voice", m.blob, { caption: m.caption, duration_sec: m.duration }); } catch (e) { fails++; } }
    if (!saved.cover_path && firstPhoto) { try { const up = await S.store.saveRecipe({ ...saved, cover_path: firstPhoto }); Object.assign(saved, up); } catch {} }
    if (fails) toast(`${fails} item${fails > 1 ? "s" : ""} couldn't be saved 😢`);
  };
  const hasPending = () => pending.notes.length + pending.memos.length + pending.photos.length > 0;

  const close = () => { clearInterval(flipTimer); clearInterval(pinTick); window.removeEventListener("resize", drawPins); if (rec) { rec.cancelled = true; rec.mr.stop(); } tabAudio?.pause(); el.remove(); document.body.style.overflow = ""; document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") tryClose(); };
  document.addEventListener("keydown", onKey);
  const tryClose = () => {
    const changed = ta.value.trim() !== (r ? recipeToText(r) : "").trim();
    if (((r && changed) || hasPending()) && !confirm("Close without saving? Your new notes, voice memos and photos here would be lost.")) return;
    close(); // new recipes keep their draft automatically
  };
  const toBase = () => {
    const p = parseBookText(ta.value);
    return { ...base, ...p, emoji: p.emoji || base.emoji || "🍳", servings: p.servings || base.servings || 2,
      ingredients: p.ingredients, steps: p.steps };
  };

  el.addEventListener("click", async (e) => {
    const t = e.target;
    const ins = t.closest("[data-ins]")?.dataset.ins;
    if (ins === "ingredients") return insert("\nIngredients\n");
    if (ins === "steps") return insert("\nSteps\n1. ");
    if (ins === "serves") return insert("Serves 2 · Prep 10 min · Cook 20 min\n");
    if (ins === "time") return insert("Prep 10 min · Cook 20 min\n");
    if (ins === "tag") return insert("#");
    const ws = t.closest("[data-wsec]"); if (ws) { base.jar_id = ws.dataset.wsec || null; drawJars(); preview(); playPop(); return; }
    const kx = t.closest("[data-kwx]"), kr = t.closest("[data-kwr]"), ka = t.closest("[data-kwadd]");
    if (kx || kr || ka) {
      const cur = { ...parsed, kw_edits: base.kw_edits || {} }; let ed = cur.kw_edits;
      if (kx) ed = kwEditRemove(ed, cur, kx.dataset.kwx);
      if (kr) { const v = prompt("What should this ingredient be called?", kr.dataset.kwr); if (v == null) return; ed = kwEditRename(ed, cur, kr.dataset.kwr, v); }
      if (ka) { const v = prompt("Add a key ingredient (e.g. strawberry)", ""); if (!v) return; ed = kwEditAdd(ed, v); }
      base.kw_edits = ed; playPop(); preview(); return;
    }
    const ts = t.closest("[data-tstart]"); if (ts) { const st = parsed.steps[+ts.dataset.tstart]; return addTimer(`${timerName(st)} · ${parsed.title || "Recipe"}`, st.timer_min || detectMinutes(st.text)); }
    const a = t.closest("[data-bw]")?.dataset.bw; if (!a) return;
    if (a === "close") return tryClose();
    if (a === "timer") return openQuickTimer(parsed.title || "Kitchen timer");
    if (a === "font") { font = font === "hand" ? "neat" : "hand"; local.set("bwFont", font); ta.classList.toggle("font-hand", font === "hand"); ta.classList.toggle("font-neat", font === "neat"); drawPins(); return; }
    if (a === "flip") {
      const sp = $("#bw-spread", el); sp.classList.toggle("show-preview"); playFlutter();
      $("#bw-flipbtn", el).textContent = sp.classList.contains("show-preview") ? "✍️ Back to writing" : "👀 See the card";
      return;
    }
    if (a === "photo") {
      const f = await pickFile(); if (!f) return;
      coverBlob = await compressImage(f); coverPreview = URL.createObjectURL(coverBlob);
      $("[data-bw=photo]", el).innerHTML = `<img src="${esc(coverPreview)}" alt="">`; preview(); return;
    }
    if (a === "form") { const d = toBase(); close(); local.set("editorMode", "form"); return openEditor(r, d, coverBlob); }
    if (a === "save") {
      const d = toBase();
      if (!d.title) { toast("Write the recipe's name on the first line 💕"); ta.focus(); ta.setSelectionRange(0, 0); return; }
      const btn = t.closest("[data-bw]"); btn.disabled = true; btn.textContent = "Saving…";
      try {
        const oldCover = r?.cover_path;
        if (coverBlob) d.cover_path = await S.store.uploadFile(coverBlob, "covers");
        const saved = await S.store.saveRecipe(d);
        if (hasPending()) { btn.textContent = "Adding extras…"; await flushPending(saved); }
        const idx = S.recipes.findIndex((x) => x.id === saved.id); if (idx >= 0) S.recipes[idx] = saved; else S.recipes.unshift(saved);
        if (!r) local.set(draftKey, "");
        await refreshUrls(); close(); playFlutter(); toast(r ? "Saved ✨" : "Added to the book 📖💕");
        if (!r) go("#/r/" + saved.id); else route();
      } catch (err) { console.error(err); toast("Couldn't save 😢 " + (err.message || "")); btn.disabled = false; btn.textContent = "Try again"; }
    }
  });
  setTimeout(() => { if (!text && matchMedia("(min-width: 760px)").matches) ta.focus(); }, 250);
}
function openRecipeWriter(r) { return local.get("editorMode", "book") === "form" ? openEditor(r) : openBookWriter(r); }

/* ---------- recipe editor ---------- */
function openEditor(r, draft, carriedBlob) {
  const isNew = !r;
  const d = draft ? JSON.parse(JSON.stringify(draft)) : r ? JSON.parse(JSON.stringify(r)) : { title: "", emoji: "🍳", description: "", jar_id: (jarById(S.section) ? S.section : (S.jars[0]?.id || null)), tags: [], prep_min: 0, cook_min: 0, servings: 2, ingredients: [{ qty: "", unit: "", name: "" }], steps: [{ text: "", timer_min: null }], cover_path: null, favorite: false };
  if (!d.ingredients?.length) d.ingredients = [{ qty: "", unit: "", name: "" }];
  if (!d.steps?.length) d.steps = [{ text: "", timer_min: null }];
  let coverBlob = carriedBlob || null, coverPreview = coverBlob ? URL.createObjectURL(coverBlob) : (d.cover_path ? S.urls[d.cover_path] : null);
  const { el, close } = sheet(`
    <div class="sheet-head"><h2>${isNew ? "New recipe ✍️" : "Edit recipe"}</h2><div class="row"><button class="btn soft small" id="ed-book">📖 Write as a page</button><button class="icon-btn" data-x aria-label="Close">✕</button></div></div>
    <div id="ed"></div>
    <div class="sheet-foot"><button class="btn ghost" data-x>Cancel</button><button class="btn" id="ed-save">${isNew ? "Add to book 📖" : "Save changes"}</button></div>`);
  const draw = () => {
    $("#ed", el).innerHTML = `
      <div class="row" style="align-items:flex-start;gap:14px;margin-bottom:12px">
        <button class="add-tile" id="ed-cover" style="width:110px;flex:none;${coverPreview ? `background:center/cover url('${esc(coverPreview)}');border-style:solid` : ""}">${coverPreview ? "" : `<div><span>📷</span>cover photo</div>`}</button>
        <div class="grow">
          <label class="field"><span>Name</span><input id="ed-title" value="${esc(d.title)}" placeholder="Strawberry pancakes"></label>
          <div class="row"><label class="field" style="width:80px"><span>Emoji</span><input id="ed-emoji" value="${esc(d.emoji)}" maxlength="4" style="text-align:center;font-size:1.3rem"></label>
          <label class="field grow"><span>Section</span><select id="ed-jar"><option value="">📎 none</option>${S.jars.map((j) => `<option value="${esc(j.id)}" ${j.id === d.jar_id ? "selected" : ""}>${esc(j.emoji)} ${esc(j.name)}</option>`).join("")}</select></label></div>
        </div>
      </div>
      ${coverPreview ? `<div style="margin:-6px 0 12px"><button class="btn ghost small" id="ed-cover-rm">Remove cover photo</button></div>` : ""}
      <label class="field"><span>A little description</span><textarea id="ed-desc" placeholder="the one we made on our first snow day…">${esc(d.description)}</textarea></label>
      <div class="row">
        <label class="field grow"><span>Prep (min)</span><input id="ed-prep" type="number" min="0" inputmode="numeric" value="${d.prep_min || ""}"></label>
        <label class="field grow"><span>Cook (min)</span><input id="ed-cook" type="number" min="0" inputmode="numeric" value="${d.cook_min || ""}"></label>
        <label class="field grow"><span>Serves</span><input id="ed-serv" type="number" min="1" inputmode="numeric" value="${d.servings || 1}"></label>
      </div>
      <label class="field"><span>Tags (comma separated)</span><input id="ed-tags" value="${esc((d.tags || []).join(", "))}" placeholder="easy, date night, vegetarian"></label>
      <div class="field"><span>Ingredients</span>
        <div class="list-rows">${d.ingredients.map((i, k) => `<div class="list-row"><input class="input qty" data-i="${k}" data-f="qty" value="${esc(i.qty)}" placeholder="2"><input class="input unit" data-i="${k}" data-f="unit" value="${esc(i.unit)}" placeholder="cups"><input class="input grow" data-i="${k}" data-f="name" value="${esc(i.name)}" placeholder="flour"><button class="rm" data-rmi="${k}" aria-label="Remove">✕</button></div>`).join("")}</div>
        <div class="row wrap"><button class="btn soft small" id="add-ing">＋ ingredient</button><button class="btn ghost small" id="paste-ing">📋 paste a list</button></div>
        <div id="paste-box"></div>
      </div>
      <div class="field"><span>Steps</span>
        <div class="list-rows">${d.steps.map((s, k) => `<div class="list-row"><span class="num">${k + 1}</span><textarea class="input grow" rows="2" data-s="${k}" data-f="text" placeholder="Whisk everything together…">${esc(s.text)}</textarea><input class="input mins" type="number" min="0" inputmode="numeric" data-s="${k}" data-f="timer_min" value="${s.timer_min || ""}" placeholder="⏱" title="Timer minutes (optional)"><button class="rm" data-rms="${k}" aria-label="Remove">✕</button></div>`).join("")}</div>
        <button class="btn soft small" id="add-step">＋ step</button>
        <div class="muted" style="font-size:.8rem;margin-top:6px">Tip: add minutes to a step and a ⏱ timer button appears on the recipe.</div>
      </div>`;
  };
  const sync = () => {
    const v = (id) => $("#" + id, el)?.value;
    if (!$("#ed-title", el)) return;
    d.title = v("ed-title"); d.emoji = v("ed-emoji") || "🍳"; d.jar_id = v("ed-jar") || null; d.description = v("ed-desc");
    d.prep_min = parseInt(v("ed-prep")) || 0; d.cook_min = parseInt(v("ed-cook")) || 0; d.servings = parseInt(v("ed-serv")) || 1;
    d.tags = v("ed-tags").split(",").map((t) => t.trim().replace(/^#/, "")).filter(Boolean);
    $$("[data-i]", el).forEach((i) => (d.ingredients[+i.dataset.i][i.dataset.f] = i.value));
    $$("[data-s]", el).forEach((i) => (d.steps[+i.dataset.s][i.dataset.f] = i.dataset.f === "timer_min" ? (parseFloat(i.value) || null) : i.value));
  };
  draw();
  el.addEventListener("click", async (e) => {
    const t = e.target;
    if (t.closest("[data-x]")) return close();
    if (t.closest("#ed-book")) { sync(); d.ingredients = d.ingredients.filter((i) => (i.name || "").trim() || (i.qty || "").trim()); d.steps = d.steps.filter((x) => (x.text || "").trim()); close(); return openBookWriter(r, d, coverBlob); }
    if (t.closest("#add-ing")) { sync(); d.ingredients.push({ qty: "", unit: "", name: "" }); draw(); $$("[data-f=qty]", el).pop()?.focus(); return; }
    if (t.closest("#add-step")) { sync(); d.steps.push({ text: "", timer_min: null }); draw(); $$("textarea[data-s]", el).pop()?.focus(); return; }
    const ri = t.closest("[data-rmi]"); if (ri) { sync(); d.ingredients.splice(+ri.dataset.rmi, 1); draw(); return; }
    const rs = t.closest("[data-rms]"); if (rs) { sync(); d.steps.splice(+rs.dataset.rms, 1); draw(); return; }
    if (t.closest("#paste-ing")) {
      $("#paste-box", el).innerHTML = `<textarea class="input" id="paste-ta" style="margin-top:8px" placeholder="2 cups flour&#10;3 eggs&#10;1 tbsp honey"></textarea><button class="btn small" id="paste-go" style="margin-top:6px">Add these</button>`;
      $("#paste-ta", el).focus(); return;
    }
    if (t.closest("#paste-go")) {
      sync(); const lines = $("#paste-ta", el).value.split("\n").map(parseIngLine).filter(Boolean);
      d.ingredients = d.ingredients.filter((i) => i.name || i.qty).concat(lines); if (!d.ingredients.length) d.ingredients.push({ qty: "", unit: "", name: "" }); draw(); return;
    }
    if (t.closest("#ed-cover-rm")) { sync(); coverBlob = null; coverPreview = null; d.cover_path = null; draw(); return; }
    if (t.closest("#ed-cover")) {
      sync(); const file = await pickFile("image/*"); if (!file) return;
      coverBlob = await compressImage(file); coverPreview = URL.createObjectURL(coverBlob); draw(); return;
    }
    if (t.closest("#ed-save")) {
      sync();
      if (!d.title.trim()) { toast("Give it a name first 💕"); $("#ed-title", el).focus(); return; }
      d.ingredients = d.ingredients.filter((i) => (i.name || "").trim() || (i.qty || "").trim());
      d.steps = d.steps.filter((s) => (s.text || "").trim());
      const btn = t.closest("#ed-save"); btn.disabled = true; btn.textContent = "Saving…";
      try {
        const oldCover = r?.cover_path;
        if (coverBlob) d.cover_path = await S.store.uploadFile(coverBlob, "covers");
        const saved = await S.store.saveRecipe(d);
        const idx = S.recipes.findIndex((x) => x.id === saved.id);
        if (idx >= 0) S.recipes[idx] = saved; else S.recipes.unshift(saved);
        await refreshUrls(); close(); toast(isNew ? "Added to the book 📖💕" : "Saved ✨");
        if (isNew) go("#/r/" + saved.id); else route();
      } catch (err) { console.error(err); toast("Couldn't save 😢 " + (err.message || "")); btn.disabled = false; btn.textContent = "Try again"; }
    }
  });
}

/* ---------- jar editor ---------- */
function openJarEditor(j) {
  const isNew = !j; const d = j ? { ...j } : { name: "", emoji: "🍯", color: JAR_COLORS[S.jars.length % JAR_COLORS.length], image_path: null, sort: S.jars.length + 1 };
  let imgBlob = null, preview = d.image_path ? S.urls[d.image_path] : null;
  const { el, close } = sheet(`
    <div class="sheet-head"><h2>${isNew ? "New jar 🫙" : "Edit jar"}</h2><button class="icon-btn" data-x aria-label="Close">✕</button></div>
    <div id="jd"></div>
    <div class="sheet-foot">${isNew ? "" : `<button class="btn ghost" id="jar-del" style="margin-right:auto">🗑 Delete</button>`}<button class="btn ghost" data-x>Cancel</button><button class="btn" id="jar-save">Save</button></div>`);
  const draw = () => {
    $("#jd", el).innerHTML = `
      <div class="row" style="gap:18px;align-items:center">
        <div class="jar" style="pointer-events:none">${jarSVG({ color: d.color, img: preview, emoji: preview ? "" : d.emoji })}<span class="jar-label">${esc(d.name || "jar name")}</span></div>
        <div class="grow">
          <label class="field"><span>Name</span><input id="jn" value="${esc(d.name)}" placeholder="Sweet Treats"></label>
          <label class="field"><span>Emoji</span><input id="je" value="${esc(d.emoji)}" maxlength="4" style="width:80px;text-align:center;font-size:1.3rem"></label>
        </div>
      </div>
      <div class="field"><span>Color</span><div class="pick-grid">${JAR_COLORS.map((c) => `<button class="swatch ${c === d.color ? "sel" : ""}" data-jc="${c}" style="background:${c}"></button>`).join("")}</div></div>
      <div class="field"><span>Photo inside the jar (optional)</span><div class="row"><button class="btn soft small" id="jimg">📷 ${preview ? "Change" : "Add"} photo</button>${preview ? `<button class="btn ghost small" id="jimg-rm">Remove</button>` : ""}</div></div>`;
  };
  draw();
  const sync = () => { d.name = $("#jn", el).value; d.emoji = $("#je", el).value || "🍯"; };
  el.addEventListener("input", () => { sync(); const l = $(".jar-label", el); if (l) l.textContent = d.name || "jar name"; });
  el.addEventListener("click", async (e) => {
    const t = e.target;
    if (t.closest("[data-x]")) return close();
    const c = t.closest("[data-jc]"); if (c) { sync(); d.color = c.dataset.jc; draw(); return; }
    if (t.closest("#jimg")) { sync(); const f = await pickFile(); if (!f) return; imgBlob = await compressImage(f, 600); preview = URL.createObjectURL(imgBlob); draw(); return; }
    if (t.closest("#jimg-rm")) { sync(); imgBlob = null; preview = null; d.image_path = null; draw(); return; }
    if (t.closest("#jar-del")) {
      if (!confirm(`Delete the "${d.name}" jar? Recipes inside stay in the book (just without a jar).`)) return;
      try { await S.store.deleteJar(d.id); S.jars = S.jars.filter((x) => x.id !== d.id); S.recipes.forEach((r) => { if (r.jar_id === d.id) r.jar_id = null; }); if (S.filter === d.id) S.filter = "all"; close(); route(); } catch { toast("Couldn't delete 😢"); }
      return;
    }
    if (t.closest("#jar-save")) {
      sync(); if (!d.name.trim()) { toast("Name the jar 💕"); return; }
      try {
        const old = j?.image_path;
        if (imgBlob) d.image_path = await S.store.uploadFile(imgBlob, "jars");
        const saved = await S.store.saveJar(d);
        const i = S.jars.findIndex((x) => x.id === saved.id); if (i >= 0) S.jars[i] = saved; else S.jars.push(saved);
        await refreshUrls(); close(); toast("Jar saved 🫙"); route();
      } catch (err) { console.error(err); toast("Couldn't save 😢"); }
    }
  });
}

/* ---------- recently deleted ---------- */
async function openTrash() {
  const { el, close } = sheet(`
    <div class="sheet-head"><h2>Recently deleted 🗑</h2><button class="icon-btn" data-x aria-label="Close">✕</button></div>
    <div class="muted" style="font-size:.88rem;margin:-6px 0 12px">Nothing here is gone. Tap <b>Restore</b> to put it back exactly as it was.</div>
    <div id="trash"><div class="muted">Loading…</div></div>`, { onClose: () => route() });
  const draw = async () => {
    let t; try { t = await S.store.listTrash(); } catch (e) { $("#trash", el).innerHTML = `<div class="muted">Couldn't load 😢</div>`; return; }
    const title = (x) => x.cb_recipes?.title || recipeById(x.recipe_id)?.title || "a recipe";
    const row = (kind, id, icon, main, sub) => `<div class="trash-row"><span class="ti">${icon}</span><div class="grow"><b>${esc(main)}</b><div class="muted">${esc(sub)}</div></div><button class="btn small" data-restore="${kind}:${esc(id)}">Restore</button><button class="btn ghost small" data-purge="${kind}:${esc(id)}" title="Delete forever">✕</button></div>`;
    const items = [
      ...t.recipes.map((r) => row("recipe", r.id, esc(r.emoji || "🍳"), r.title, `recipe · deleted ${timeAgo(r.deleted_at)}`)),
      ...t.notes.map((n) => row("note", n.id, "📝", n.body.slice(0, 60), `note on ${title(n)} · ${timeAgo(n.deleted_at)}`)),
      ...t.media.map((m) => row("media", m.id, m.kind === "voice" ? "🎙️" : "📷", m.caption || (m.kind === "voice" ? "voice memo" : "photo"), `on ${title(m)} · ${timeAgo(m.deleted_at)}`))
    ];
    $("#trash", el).innerHTML = items.length ? items.join("") : `<div class="empty"><div class="big">✨</div><span class="hand">nothing deleted, everything is safe</span></div>`;
  };
  draw();
  el.addEventListener("click", async (e) => {
    if (e.target.closest("[data-x]")) return close();
    const rs = e.target.closest("[data-restore]");
    if (rs) { const [k, id] = rs.dataset.restore.split(":"); try { await S.store.restore(k, id); if (k === "recipe") { S.recipes = await S.store.listRecipes(); await refreshUrls(); } toast("Brought back 💕"); draw(); } catch { toast("Couldn't restore 😢"); } return; }
    const pg = e.target.closest("[data-purge]");
    if (pg) {
      const [k, id] = pg.dataset.purge.split(":");
      if (!confirm("Delete this forever? This one can't be undone.")) return;
      try { await S.store.purge(k, id); draw(); } catch { toast("Couldn't delete 😢"); }
    }
  });
}

/* ---------- settings ---------- */
function openSettings(focus) {
  const { el, close } = sheet(`
    <div class="sheet-head"><h2>Settings ✨</h2><button class="icon-btn" data-x aria-label="Close">✕</button></div>
    <div id="st"></div>`, { onClose: () => route() });
  const draw = () => {
    const s = S.settings, intro = introMode(), key = currentThemeKey();
    $("#st", el).innerHTML = `
    <div class="settings-group" id="sg-cover"><h3>📕 The cover</h3>
      <div class="mini-preview">${coverHTML()}</div>
      <label class="field"><span>Name on the cover</span><input id="s-title" value="${esc(s.title)}" maxlength="24"></label>
      <label class="field"><span>Little line underneath</span><input id="s-sub" value="${esc(s.subtitle)}" maxlength="40"></label>
      <div class="field"><span>Engraving</span><div class="seg">${[["deboss", "Pressed in"], ["gold", "Gold foil"], ["silver", "Silver foil"]].map(([k, l]) => `<button data-eng="${k}" class="${s.engraving === k ? "sel" : ""}">${l}</button>`).join("")}</div></div>
      <div class="field"><span>Cover color</span><div class="pick-grid">${COVER_COLORS.map((c) => `<button class="swatch ${c === s.coverColor ? "sel" : ""}" data-cc="${c}" style="background:${c}"></button>`).join("")}<label class="swatch" style="display:grid;place-items:center;background:conic-gradient(red,orange,yellow,lime,cyan,blue,magenta,red);cursor:pointer" title="Any color"><input type="color" id="s-cc" value="${esc(s.coverColor)}" style="opacity:0;width:0;height:0"></label></div></div>
      <div class="field"><span>Emblem</span><div class="pick-grid">${EMBLEMS.map((e) => `<button class="swatch ${e === s.emblem ? "sel" : ""}" data-em="${e}" style="background:var(--paper);font-size:1.2rem">${e}</button>`).join("")}</div></div>
      <div class="field"><span>Or a photo on the cover</span><div class="row"><button class="btn soft small" id="s-photo">📷 ${s.coverPhoto ? "Change" : "Add"} photo</button>${s.coverPhoto ? `<button class="btn ghost small" id="s-photo-rm">Use emblem instead</button>` : ""}</div></div>
      <div class="field"><span>Bookmark ribbon</span><div class="pick-grid">${RIBBON_COLORS.map((c) => `<button class="swatch ${c === s.bookmark ? "sel" : ""}" data-bm="${c}" style="background:${c}"></button>`).join("")}</div></div>
      <div class="field"><span>Gift ribbon (intro)</span><div class="pick-grid">${RIBBON_COLORS.map((c) => `<button class="swatch ${c === s.gift ? "sel" : ""}" data-gf="${c}" style="background:${c}"></button>`).join("")}</div></div>
      <label class="field"><span>Greeting name</span><input id="s-greet" value="${esc(s.greetName)}" maxlength="24"></label>
    </div>

    <div class="settings-group"><h3>🎨 Look & feel</h3>
      <div class="settings-row"><span>Theme</span><div class="seg"><button data-tm="auto" class="${s.themeMode !== "manual" ? "sel" : ""}">🍂 Follow the seasons</button><button data-tm="manual" class="${s.themeMode === "manual" ? "sel" : ""}">Pick one</button></div></div>
      ${s.themeMode === "manual" ? `<div class="pick-grid" style="margin:6px 0 10px">${Object.entries(THEMES).map(([k, t]) => `<button class="theme-tile ${k === s.theme ? "sel" : ""}" data-th="${k}" style="background:${t.c.bg};color:${t.c.ink}"><span>${t.emoji} ${esc(t.name)}</span><span class="dots"><i style="background:${t.c.accent}"></i><i style="background:${t.c.bg2}"></i><i style="background:${t.c.chip}"></i></span></button>`).join("")}</div>`
        : `<div class="muted" style="font-size:.88rem;margin:-2px 0 8px">Right now: ${THEMES[key].emoji} ${esc(THEMES[key].name)} — it changes by itself every season.</div>`}
      <div class="settings-row"><span>Time of day</span><div class="seg">${[["auto", "Auto 🌗"], ["day", "Day ☀️"], ["night", "Night 🌙"]].map(([k, l]) => `<button data-dm="${k}" class="${(s.dayMode || "auto") === k ? "sel" : ""}">${l}</button>`).join("")}</div></div>
      <div class="settings-row"><span>Background pattern</span><div class="seg">${[["off", "Off"], ["subtle", "Subtle"], ["cozy", "Cozy"]].map(([k, l]) => `<button data-pt="${k}" class="${(s.pattern || "subtle") === k ? "sel" : ""}">${l}</button>`).join("")}</div></div>
      <div class="settings-row"><span>Floating snow, petals & leaves</span><label class="switch"><input type="checkbox" id="s-fl" ${s.floaties !== false ? "checked" : ""}></label></div>
    </div>

    <div class="settings-group"><h3>🎀 Opening</h3>
      <div class="muted" style="font-size:.85rem;margin-bottom:8px">Saved on this device only.</div>
      <div class="seg" style="margin-bottom:8px">${[["ribbon", "Ribbon & flip 🎀"], ["cover", "Just the cover"], ["none", "Straight to recipes"]].map(([k, l]) => `<button data-in="${k}" class="${intro === k ? "sel" : ""}">${l}</button>`).join("")}</div>
      <div class="settings-row"><span>Page sounds</span><label class="switch"><input type="checkbox" id="s-snd" ${soundsOn() ? "checked" : ""}></label></div>
      <div class="settings-row"><span>Timer pop-up alerts</span><button class="btn soft small" id="s-notif">${"Notification" in window && Notification.permission === "granted" ? "On ✓" : "Turn on"}</button></div>
    </div>

    <div class="settings-group"><h3>🗑 Recently deleted</h3>
      <div class="settings-row"><span class="muted" style="font-weight:600">Deleted recipes, notes, photos and voice memos wait here until you restore them.</span><button class="btn soft small" id="s-trash">Open</button></div>
    </div>
    <div class="settings-group"><h3>👤 Account</h3>
      ${S.store.kind === "supabase" ? `
        <div class="invite-box">
          <div><b>Invite someone 💌</b><div class="muted" style="font-size:.85rem">Send this link. They tap it, pick an email & password, and they're in.</div></div>
          <div class="row wrap" style="margin-top:10px"><button class="btn small" id="s-invite">💌 Share invite link</button><button class="btn soft small" id="s-copy">Copy link</button></div>
          <div class="invite-link muted" id="s-link"></div>
        </div>
        <div class="settings-row"><span>My signature</span><div class="row"><input class="input" id="s-myname" maxlength="20" style="width:130px" value="${esc(S.people?.[S.store.myId()]?.name || "")}"><input class="input" id="s-myemoji" maxlength="4" style="width:56px;text-align:center" value="${esc(S.people?.[S.store.myId()]?.emoji || "💕")}"><button class="btn soft small" id="s-name-save">Save</button></div></div>
        <details class="mini-details"><summary>Book code</summary>
          <div class="muted" style="font-size:.85rem;margin:6px 0">The invite link uses this code. Change it and old invite links stop working (people already inside stay in).</div>
          <div class="row"><input class="input grow" id="s-code" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="loading…"><button class="btn soft small" id="s-code-save">Save</button></div>
        </details>
        <details class="mini-details"><summary>Change my password</summary>
          <div class="row" style="margin-top:8px"><input class="input grow" type="password" id="s-pw" minlength="6" autocomplete="new-password" placeholder="new password (6+ characters)"><button class="btn soft small" id="s-pw-save">Save</button></div>
        </details>
        <div class="settings-row"><span class="muted">${esc(S.store.email())}</span><button class="btn soft small" id="s-out">Sign out</button></div>` : `<div class="muted">Saved on this device only (local mode).</div>`}
      <div class="muted hand" style="font-size:1.3rem;text-align:center;margin-top:12px">made with love for ${esc(s.greetName || s.title)} 💕</div>
    </div>`;
  };
  draw();
  if (focus === "cover") setTimeout(() => $("#s-title", el)?.focus(), 300);
  el.addEventListener("toggle", async (e) => {
    const inp = e.target.querySelector?.("#s-code"); if (!inp || !e.target.open || inp.value) return;
    try { inp.value = (await S.store.getCode()) || ""; } catch {}
  }, true);
  const redrawPreview = () => { const p = $(".mini-preview", el); if (p) p.innerHTML = coverHTML(); };
  el.addEventListener("input", (e) => {
    const id = e.target.id;
    if (id === "s-title") { updateSettings({ title: e.target.value || "Sille" }); redrawPreview(); }
    if (id === "s-sub") { updateSettings({ subtitle: e.target.value }); redrawPreview(); }
    if (id === "s-greet") updateSettings({ greetName: e.target.value });
    if (id === "s-cc") { updateSettings({ coverColor: e.target.value }); redrawPreview(); }
  });
  el.addEventListener("change", (e) => {
    if (e.target.id === "s-fl") updateSettings({ floaties: e.target.checked });
    if (e.target.id === "s-snd") { local.set("sounds", e.target.checked); if (e.target.checked) playPop(); }
  });
  el.addEventListener("click", async (e) => {
    const t = e.target, ds = (k) => t.closest(`[data-${k}]`)?.dataset[k];
    if (t.closest("[data-x]")) return close();
    let v;
    if ((v = ds("eng"))) { updateSettings({ engraving: v }); return draw(); }
    if ((v = ds("cc"))) { updateSettings({ coverColor: v }); return draw(); }
    if ((v = ds("em"))) { updateSettings({ emblem: v }); return draw(); }
    if ((v = ds("bm"))) { updateSettings({ bookmark: v }); return draw(); }
    if ((v = ds("gf"))) { updateSettings({ gift: v }); return draw(); }
    if ((v = ds("tm"))) { updateSettings({ themeMode: v, theme: S.settings.theme || currentThemeKey() }); return draw(); }
    if ((v = ds("th"))) { updateSettings({ theme: v }); return draw(); }
    if ((v = ds("dm"))) { updateSettings({ dayMode: v }); return draw(); }
    if ((v = ds("pt"))) { updateSettings({ pattern: v }); return draw(); }
    if ((v = ds("in"))) { local.set("intro", v); return draw(); }
    if ((v = ds("ej"))) { close(); return openJarEditor(jarById(v)); }
    if (t.closest("#s-newjar")) { close(); return openJarEditor(null); }
    if (t.closest("#s-notif")) { if ("Notification" in window) { await Notification.requestPermission(); draw(); } else toast("Not supported on this device"); return; }
    if (t.closest("#s-invite") || t.closest("#s-copy")) {
      try {
        const code = await S.store.getCode(); if (!code) return toast("Couldn't make a link 😢");
        const link = `${location.origin}${location.pathname}#/invite/${encodeURIComponent(code)}`;
        $("#s-link", el).textContent = link;
        if (t.closest("#s-invite") && navigator.share) { try { await navigator.share({ title: `${S.settings.title}'s Cookbook`, text: "Come cook with me 💕", url: link }); } catch {} return; }
        await navigator.clipboard.writeText(link); toast("Invite link copied 💌");
      } catch (e) { toast("Couldn't copy, press and hold the link below to copy it"); }
      return;
    }
    if (t.closest("#s-name-save")) {
      const n = $("#s-myname", el).value.trim(), em = $("#s-myemoji", el).value.trim() || "💕"; if (!n) return toast("Type your name 💕");
      try { const p = await S.store.saveProfile(n, em); S.people[p.user_id] = p; toast(`Signed as ${n} ${em}`); } catch { toast("Couldn't save 😢"); }
      return;
    }
    if (t.closest("#s-code-save")) {
      const v = $("#s-code", el).value.trim(); if (v.length < 4) return toast("Make it at least 4 characters");
      try { (await S.store.setCode(v)) ? toast("Book code updated 🗝️") : toast("Couldn't change it 😢"); $("#s-link", el).textContent = ""; } catch { toast("Couldn't change it 😢"); }
      return;
    }
    if (t.closest("#s-pw-save")) {
      const v = $("#s-pw", el).value; if (v.length < 6) return toast("Password needs at least 6 characters");
      try { await S.store.setPassword(v); $("#s-pw", el).value = ""; toast("Password changed 🔒"); } catch (e) { toast(friendlyAuthError(e)); }
      return;
    }
    if (t.closest("#s-trash")) { close(); return openTrash(); }
    if (t.closest("#s-out")) { await S.store.signOut(); close(); location.hash = ""; location.reload(); return; }
    if (t.closest("#s-photo")) {
      const f = await pickFile(); if (!f) return; toast("Uploading… 📷");
      try { const blob = await compressImage(f, 900); const old = S.settings.coverPhoto; const p = await S.store.uploadFile(blob, "cover"); await refreshUrls([p]); updateSettings({ coverPhoto: p }); draw(); }
      catch { toast("Couldn't upload 😢"); }
      return;
    }
    if (t.closest("#s-photo-rm")) { const old = S.settings.coverPhoto; updateSettings({ coverPhoto: null }); return draw(); }
  });
}

/* ============================================================
   BOOT
   ============================================================ */
function startApp() {
  hideLoading();
  drawTimers();
  const h = location.hash;
  if (!h || h === "#/" || h === "#") {
    if (introMode() === "none") { S.introPending = false; return go("#/book"); }
  }
  route();
}
function injectPaperShapes() {
  const zig = [], n = 24;
  for (let i = 0; i <= n; i++) zig.push(`${(i * 100 / n).toFixed(2)}% ${i % 2 ? "7px" : "0px"}`);
  for (let i = n; i >= 0; i--) zig.push(`${(i * 100 / n).toFixed(2)}% calc(100% - ${i % 2 ? "7px" : "0px"})`);
  const torn = ["0% 0%", "100% 0%"]; const jag = [6, 2, 9, 4, 11, 3, 7, 1, 10, 5, 8, 2, 12, 4, 6, 9, 3, 10, 5, 7];
  for (let i = jag.length - 1; i >= 0; i--) torn.push(`${(i * 100 / (jag.length - 1)).toFixed(2)}% calc(100% - ${jag[i]}px)`);
  const st = document.createElement("style");
  st.textContent = `.p-receipt{clip-path:polygon(${zig.join(",")})}.p-torn{clip-path:polygon(${torn.join(",")})}`;
  document.head.appendChild(st);
}
async function boot() {
  S.pantry = new Set(local.get("pantry", []));
  S.section = local.get("section", "all");
  window.__bootTimer = setTimeout(() => {
    if (!document.getElementById("loading")) return;
    hideLoading();
    app().innerHTML = `<div class="auth-wrap"><div class="auth-card"><div class="big-emoji">🐢</div><h1>Taking a while…</h1><p class="muted">The cookbook couldn't connect. Check your internet and try again.</p><button class="btn" onclick="location.reload()">Try again</button></div></div>`;
  }, 15000);
  injectPaperShapes();
  applyTheme(true);
  const inv = location.hash.match(/^#\/invite\/(.+)$/);
  if (inv) { local.set("invite", decodeURIComponent(inv[1])); history.replaceState(null, "", location.pathname + location.search + "#/"); }
  const cfg = window.COOKBOOK_CONFIG || {};
  const useLocal = /[?&]local\b/.test(location.search) || !cfg.supabaseUrl || !cfg.supabaseKey;
  S.store = useLocal ? new LocalStore() : new SupaStore(cfg);
  try {
    const signedIn = await S.store.init();
    if (useLocal || signedIn) return afterLogin();
    renderAuth();
    S.store.sb.auth.onAuthStateChange((ev, session) => { if (ev === "SIGNED_IN" && currentView === "auth") { S.store.session = session; afterLogin(); } });
  } catch (e) {
    console.error(e); hideLoading();
    app().innerHTML = `<div class="auth-wrap"><div class="auth-card"><div class="big-emoji">🥺</div><h1>Oops</h1><p class="muted">${esc(e.message || "Something went wrong")}</p><button class="btn" onclick="location.reload()">Try again</button></div></div>`;
  }
}
// keep the theme fresh (time of day / season) and data fresh when coming back
setInterval(() => S.settings && applyTheme(), 60000);
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible" || !S.store || Date.now() - S.lastLoad < 30000) return;
  if (currentView !== "book") return;
  try { await loadAll(); renderCards(); } catch {}
});
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
boot();
})();
