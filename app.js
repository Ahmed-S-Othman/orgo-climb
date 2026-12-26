'use strict';
{
const { mechs, quiz, syn, reag, peaks } = window.DATA, D = window.Draw;
const app = document.getElementById('app');
const byId = Object.fromEntries(mechs.map((m) => [m.id, m]));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (s) => esc(s).replace(/SN(1|2|Ar)\b/g, 'S\u0001$1').replace(/\bE([12])/g, 'E\u0002$1').replace(/([A-Za-z)])(\d+)(?![\d-]*[a-z]{3})/g, (_, a, b) => a + b.replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[d])).replace(/\b(H₃O|NO₂|H)\+(?!\w)/g, '$1⁺').replace(/S\u0001([^\s,.:;?)]+)/g, (_, x) => 'S<sub>N</sub>' + x.replace(/[₁₂]/g, (d) => '₀₁₂'.indexOf(d))).replace(/\u0002/g, '');
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, n) => shuffle(a).slice(0, n);
const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 6e4) / 864e5); };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- saved progress ---------- */
const KEY = 'orgo-climb', GAP = [0, 1, 3, 7, 14, 30, 60, 90];
const blank = () => ({ v: 1, lv: {}, cards: {}, days: [], set: { open: false, timers: false }, seen: 0, at: 0 });
const num = (x, lo, hi, d) => (Number.isFinite(+x) ? Math.min(hi, Math.max(lo, Math.round(+x))) : d);
function clean(o) {
  const s = blank(); if (!o || typeof o !== 'object') return s;
  for (const k of Object.keys(o.lv || {})) if (/^p[1-7]-[a-z0-9-]+$/.test(k)) s.lv[k] = num(o.lv[k], 1, 3, 1);
  for (const k of Object.keys(o.cards || {})) if (byId[k]) { const c = o.cards[k] || {}; s.cards[k] = { b: num(c.b, 1, 7, 1), d: num(c.d, 0, 1e6, 0), n: num(c.n, 0, 1e6, 0), x: num(c.x, 0, 1e6, 0), l: num(c.l, 0, 1e6, 0) }; }
  if (Array.isArray(o.days)) s.days = [...new Set(o.days.map((d) => num(d, 0, 1e6, 0)))].filter(Boolean).sort((a, b) => a - b).slice(-400);
  s.set.open = !!(o.set && o.set.open); s.set.timers = !!(o.set && o.set.timers); s.seen = o.seen ? 1 : 0; s.at = num(o.at, 0, 1e14, 0); return s;
}
function merge(a, b) {
  const s = clean(a.at >= b.at ? a : b), o = a.at >= b.at ? b : a;
  for (const k in o.lv) s.lv[k] = Math.max(s.lv[k] || 0, o.lv[k]);
  for (const k in o.cards) if (!s.cards[k] || o.cards[k].l > s.cards[k].l || (o.cards[k].l === s.cards[k].l && o.cards[k].n > s.cards[k].n)) s.cards[k] = o.cards[k];
  s.days = [...new Set([...s.days, ...o.days])].sort((x, y) => x - y); s.seen = a.seen || b.seen; return s;
}
let S = blank(), cloud = null, cloudT = 0, storeOk = true;
try { localStorage.setItem(KEY + '-t', '1'); localStorage.removeItem(KEY + '-t'); } catch (e) { storeOk = false; }
try { S = clean(JSON.parse(localStorage.getItem(KEY))); } catch (e) { S = blank(); }
function save() {
  S.at = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); storeOk = true; } catch (e) { storeOk = false; }
  if (cloud) { clearTimeout(cloudT); cloudT = setTimeout(push, 1200); }
}
let pushing = false, again = false;
async function push() { if (pushing) { again = true; return; } pushing = true; try { await cloud.set({ json: JSON.stringify(S) }); } catch (e) { /* kept on this device */ } pushing = false; if (again) { again = false; push(); } }
(async () => {
  if (!window.claude || !window.claude.use) return;
  try {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!db || !user) return;
    const id = await user.id(); if (!id) return; const doc = db.doc('data/users/' + id + '/progress'), snap = await doc.get();
    if (snap.exists) { const got = clean(JSON.parse(snap.data().json)); S = merge(S, got); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* fine */ } if (onTab) go(view); }
    if (snap.exists || !(snap.metadata && snap.metadata.fromCache)) cloud = doc; if (cloud && S.at) push();
  } catch (e) { /* works without it */ }
})();
function touchDay() { const t = today(); if (!S.days.includes(t)) S.days.push(t); }
function streak() { let t = today(), n = 0; if (!S.days.includes(t)) t--; while (S.days.includes(t)) { n++; t--; } return n; }
function grade(id, miss, hints, guided) {
  const t = today(), c = S.cards[id] || { b: 0, d: 0, n: 0, x: 0, l: 0 }; c.n++; if (miss) c.x++;
  if (guided) { if (!c.b) { c.b = 1; c.d = t + 1; } }
  else if (!miss && !hints) { if (!c.b || t >= c.d) { c.b = Math.min(7, c.b + 1); c.d = t + GAP[c.b]; } }
  else { c.b = miss + hints <= 1 ? Math.max(1, c.b - 1) : 1; c.d = t + 1; }
  c.l = t; S.cards[id] = c; touchDay(); save();
}
const due = () => mechs.filter((m) => S.cards[m.id] && S.cards[m.id].d <= today()).sort((a, b) => S.cards[a.id].d - S.cards[b.id].d);
const weak = () => mechs.filter((m) => { const c = S.cards[m.id]; return c && c.x > 0 && (c.b <= 1 || c.x / c.n > 0.4); });
const rank = (id) => { const c = S.cards[id]; return !c ? ['Not learned yet', 0] : c.b >= 4 ? ['Gold', 3] : c.b >= 2 ? ['Silver', 2] : ['Learning', 1]; };
const dueText = (id) => { const c = S.cards[id]; if (!c) return ''; const n = c.d - today(); return n <= 0 ? 'due today' : n === 1 ? 'due tomorrow' : `due in ${n} days`; };

/* ---------- levels ---------- */
function levels(p) {
  const ms = mechs.filter((m) => m.p === p), L = []; let odd = 0;
  ms.forEach((m, i) => {
    L.push({ id: `p${p}-${m.id}`, t: 'learn', ms: [m.id], name: m.name, sub: m.tag });
    if (i % 2 === 1 || i === ms.length - 1) { const two = i % 2 === 1 ? [ms[i - 1].id, m.id] : [ms[i - 1].id, m.id]; L.push(odd++ % 2 === 0 ? { id: `p${p}-pre${i}`, t: 'predict', ms: two, name: 'Predict the product', sub: 'Pick what forms' } : { id: `p${p}-fix${i}`, t: 'fix', ms: two, name: 'Fix the mistake', sub: 'Find the bad arrow' }); }
  });
  L.push({ id: `p${p}-blind`, t: 'blind', ms: ms.map((m) => m.id), name: 'Blind draw', sub: 'Three at random, checked at the end' });
  L.push({ id: `p${p}-battle`, t: 'battle', name: p === 1 ? 'Boss: SN1 or SN2?' : 'Lookalike battle', sub: 'Choose the pathway', boss: p === 1 });
  if (p > 1) L.push({ id: `p${p}-summit`, t: 'summit', name: 'Summit: build the molecule', sub: 'Uses everything so far', boss: true });
  return L;
}
const LV = Object.fromEntries(peaks.map((p) => [p.n, levels(p.n)]));
const doneCount = (p) => LV[p].filter((l) => S.lv[l.id]).length;
const peakOpen = (p) => S.set.open || p === 1 || !!S.lv[LV[p - 1][LV[p - 1].length - 1].id];
const lvOpen = (p, i) => S.set.open || (peakOpen(p) && (i === 0 || !!S.lv[LV[p][i - 1].id] || !!S.lv[LV[p][i].id]));
const curPeak = () => { for (const p of peaks) if (doneCount(p.n) < LV[p.n].length) return p.n; return 7; };

/* ---------- helpers ---------- */
let view = 'climb', onTab = false, dayShown = 0, shownPeak = 0, timers = [], raf = 0;
const later = (f, ms) => { const t = setTimeout(f, ms); timers.push(t); return t; };
function stop() { timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); timers = []; cancelAnimationFrame(raf); }
const $ = (s) => app.querySelector(s);
function show(html, bg) { stop(); onTab = false; app.innerHTML = html; app.style.background = bg || ''; document.body.style.background = bg || '#0d2b2e'; }
const on = (sel, f) => app.querySelectorAll(sel).forEach((e) => e.addEventListener('click', (ev) => f(e, ev)));
let toastT = 0; function toast(t) { const e = document.getElementById('toast'); e.textContent = t; e.className = 'on'; clearTimeout(toastT); toastT = setTimeout(() => { e.className = ''; }, 2200); }
const X = '<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M4 4l14 14M18 4L4 18" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>';
const stars = (n) => `<span class="st" role="img" aria-label="${n} of 3 stars">${'★'.repeat(n)}${'☆'.repeat(3 - n)}</span>`;
const tabs = (v) => `<nav class="tabs">${[['climb', 'Climb'], ['free', 'Free play'], ['cards', 'Cards'], ['peaks', 'Peaks']].map(([k, t]) => `<button data-tab="${k}" class="${k === v ? 'on' : ''}" ${k === v ? 'aria-current="page"' : ''}>${t}</button>`).join('')}</nav>`;
function go(v) { view = v; ({ climb, free, cards, peaks: peakList })[v](); }
const wake = () => { if (!document.hidden && onTab && dayShown !== today()) go(view); }; document.addEventListener('visibilitychange', wake); addEventListener('pageshow', wake);
const bindTabs = () => { onTab = true; dayShown = today(); on('[data-tab]', (e) => { if (e.dataset.tab === 'climb') shownPeak = 0; go(e.dataset.tab); }); };
const bar = (done, total, label) => total > 14 ? `<div class="bar"><button class="x" data-quit aria-label="Leave">${X}</button><b style="flex:1" id="left">${done} done</b><b>${label}</b></div>` : `<div class="bar"><button class="x" data-quit aria-label="Leave">${X}</button><div class="prog" role="img" aria-label="${done} of ${total} done">${Array.from({ length: total }, (_, i) => `<i class="${i < done ? 'd' : ''}"></i>`).join('')}</div><b>${label}</b></div>`;
let shut = 0; const guard = () => { shut = performance.now() + 320; };
app.addEventListener('click', (e) => { if (performance.now() < shut) { e.stopPropagation(); e.preventDefault(); } }, true);
function modal(title, text, btns) {
  const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2><p>${esc(text)}</p>${btns.map((b, i) => `<button class="btn ${b[2] || 'white'}" data-i="${i}">${esc(b[0])}</button>`).join('')}</div>`;
  shut = 0; app.appendChild(m); m.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { m.remove(); const f = btns[+b.dataset.i][1]; if (f) f(); })); m.querySelector('button').focus();
}
const leave = (f) => modal('Leave this level?', 'Mechanisms you already finished are saved.', [['Keep going', null, 'dark'], ['Leave', f]]);

/* ---------- climb ---------- */
function climb() {
  view = 'climb'; const p = shownPeak || curPeak(); shownPeak = p; const pk = peaks[p - 1], L = LV[p], open = peakOpen(p);
  const W = Math.min(520, app.clientWidth || 390), gap = 80, top = 78, H = top + (L.length - 1) * gap + 78;
  const now = L.findIndex((l) => !S.lv[l.id]);
  const pos = L.map((l, i) => { const y = H - 58 - i * gap; return l.boss ? [W * 0.2, y] : [W * (i % 2 ? 0.27 : 0.13) + 6, y]; });
  const path = 'M' + pos.map((q) => q.map(Math.round).join(' ')).join('L');
  const n = due().length, st = streak(), learned = Object.keys(S.cards).length;
  show(`<div class="scr"><div class="pad" style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding-bottom:10px;flex:none"><div><button class="link" data-peaks style="padding:0;min-height:34px;font-size:15px">Peak ${p} of 7, ${esc(pk.part)}</button><h1>${esc(pk.name)}</h1></div>${st ? `<div class="streak" style="margin-top:6px">${st}-day streak</div>` : ''}</div>
  <div class="scroll"><div class="map" style="height:${H}px"><svg class="bg" viewBox="0 0 ${W} ${H}" aria-hidden="true"><circle cx="${W * 0.84}" cy="46" r="34" fill="#fff" fill-opacity=".45"/><path d="M${-W * 0.3} ${H}L${-W * 0.2} ${H * 0.4}L${W * 0.2} 30L${W * 0.62} ${H * 0.22 + 60}L${W * 1.2} ${H * 0.5}V${H}Z" fill="#168078"/><path d="M${W * 0.2} 30L${W * 0.62} ${H * 0.22 + 60}L${W * 1.2} ${H * 0.5}V${H}H${W * 0.66}L${W * 0.52} ${H * 0.72}L${W * 0.62} ${H * 0.45}L${W * 0.4} ${H * 0.22}Z" fill="#0b5f60"/><path d="${path}" fill="none" stroke="#ffd23f" stroke-width="6" stroke-linecap="round" stroke-dasharray="1 14"/></svg>
  ${L.map((l, i) => { const [x, y] = pos[i], op = lvOpen(p, i), s = S.lv[l.id], c = i === now && op; return `<button class="lv ${l.boss ? 'boss' : ''} ${op ? '' : 'lock'} ${c && !l.boss ? 'now' : ''}" data-lv="${i}" style="left:${x}px;top:${y}px" aria-label="Level ${i + 1}: ${esc(l.name)}${op ? '' : ', locked'}"><span>${l.boss ? '‡' : i + 1}</span></button><div class="tag ${c ? 'now' : ''}" style="left:${x + 46}px;top:${y}px">${fmt(l.name)}<small>${s ? stars(s) : op ? fmt(l.sub) : 'Locked'}</small></div>`; }).join('')}</div></div>
  <div class="foot"><p>${!storeOk ? 'This browser is not saving progress. Use Peaks, then settings, to copy a backup code.' : !learned ? 'Start with level 1. Each one takes a few minutes.' : n ? `${n} mechanism${n === 1 ? ' is' : 's are'} due for review` : 'Nothing due right now. Keep climbing.'}</p><button class="btn" data-run>${!learned ? 'Start climbing' : n ? 'Start 5-minute run' : now >= 0 && open ? 'Next level' : '5-minute mix'}</button></div>${tabs('climb')}</div>`, pk.c);
  bindTabs(); on('[data-peaks]', () => go('peaks'));
  on('[data-lv]', (e) => { const i = +e.dataset.lv; if (!lvOpen(p, i)) { toast(peakOpen(p) ? 'Finish the level below first.' : `Reach the top of peak ${p - 1} first.`); return; } start(p, i); });
  on('[data-run]', () => { if (!learned) { const q = curPeak(); start(q, Math.max(0, LV[q].findIndex((l) => !S.lv[l.id]))); return; } if (n) fiveMin(); else if (now >= 0 && open) start(p, now); else fiveMin(); });
  const sc = $('.scroll'), y = pos[now < 0 ? L.length - 1 : now][1]; sc.scrollTop = Math.max(0, y - sc.clientHeight * 0.55);
}
function peakList() {
  view = 'peaks';
  show(`<div class="scr"><div class="pad" style="display:flex;justify-content:space-between;align-items:center;flex:none"><div><h1>Seven peaks</h1><p>Start at the bottom. Each one is harder.</p></div><button class="x" data-set aria-label="Settings"><svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><path d="M3 7h12M21 7h2M3 19h4M13 19h10" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="18" cy="7" r="3.4" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="10" cy="19" r="3.4" fill="none" stroke="currentColor" stroke-width="3"/></svg></button></div><div class="scroll" style="display:flex;flex-direction:column">${peaks.slice().reverse().map((p) => { const d = doneCount(p.n), t = LV[p.n].length, h = 20 + p.n * 10; return `<button class="peak" data-p="${p.n}" style="background:${p.c}"><svg viewBox="0 0 150 88" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><path d="M20 88L85 ${88 - h}L150 88Z" fill="${p.d}"/></svg><div class="n">${p.n}</div><div><h2>${esc(p.name)}</h2><small>${esc(p.part)}, ${peakOpen(p.n) ? (d === t ? 'complete' : `${d} of ${t} levels`) : 'locked'}</small></div></button>`; }).join('')}</div>${tabs('peaks')}</div>`, '#ffffff');
  bindTabs(); on('[data-p]', (e) => { shownPeak = +e.dataset.p; climb(); }); on('[data-set]', settings); const sc = $('.scroll'); sc.scrollTop = sc.scrollHeight;
}

/* ---------- drawing ---------- */
function hitters(m, rmax) {
  const seg = (p, a, b, lo, hi) => { const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1, t = Math.max(lo, Math.min(hi, ((p[0] - a.x) * dx + (p[1] - a.y) * dy) / l)); return Math.hypot(p[0] - a.x - t * dx, p[1] - a.y - t * dy); };
  const src = (p) => { let best = null; const put = (d, o) => { if (d <= rmax && (!best || d < best.d)) best = { d, ...o }; };
    for (const a of Object.values(m.A)) { const has = a.e > 0; let d = Math.hypot(a.x - p[0], a.y - p[1]); (a.lpp || []).concat(a.radp ? [a.radp] : []).forEach((q) => { d = Math.min(d, Math.hypot(q[0] - p[0], q[1] - p[1])); }); if (has) put(d, { t: 'a', id: a.id }); else put(d + 5, { t: 'x', id: a.id }); }
    for (const b of Object.values(m.B)) put(seg(p, m.A[b.i], m.A[b.j], 0.25, 0.75), { t: 'b', i: b.i, j: b.j }); return best; };
  const dst = (p, from, news) => { let best = null; const put = (d, o) => { if (d <= rmax && (!best || d < best.d)) best = { d, ...o }; };
    for (const a of Object.values(m.A)) { if (from.t === 'a' && from.id === a.id) continue; put(Math.hypot(a.x - p[0], a.y - p[1]), { t: 'a', id: a.id }); }
    for (const b of Object.values(m.B)) { if (from.t === 'b' && D.key(from.i, from.j) === D.key(b.i, b.j)) continue; put(seg(p, m.A[b.i], m.A[b.j], 0.4, 0.6) + 7, { t: 'b', i: b.i, j: b.j }); }
    news.forEach((ar) => { const q = D.mid(m, ar.d); const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < 20) put(d + 2, { t: 'v', ar }); }); return best; };
  return { src, dst };
}
const srcOf = (u) => (u.t === 'a' ? [u.id] : [u.i, u.j]);
function same(ar, u) {
  const s = srcOf(u.s); if (s.length !== ar.s.length || !s.every((x) => ar.s.includes(x))) return false;
  const d = u.d; if (d.t === 'v') return D.key(...d.ar.d) === D.key(...ar.d) && ar.d.length === 2;
  if (d.t === 'a') return d.id === ar.f;
  return ar.d.length === 2 && !!ar.e && D.key(d.i, d.j) === D.key(...ar.d);
}
/* every symmetric way to draw a step is allowed, but all its arrows must belong to one consistent way */
const fresh = (step) => (step.v || [step.ar]).map((v) => ({ v, used: [] }));
function advance(hyps, u) { const out = []; hyps.forEach((h) => h.v.forEach((ar, q) => { if (!h.used.includes(q) && same(ar, u)) out.push({ v: h.v, used: [...h.used, q], ar }); })); return out; }
const NAMES = { H: 'hydrogen', C: 'carbon', N: 'nitrogen', O: 'oxygen', Br: 'bromine', Cl: 'chlorine', I: 'iodine', B: 'boron', S: 'sulfur', P: 'phosphorus', Fe: 'iron', Al: 'aluminum', Mg: 'magnesium' };
function whyNoStart(a) {
  if (a.q > 0 && !a.e) return `That ${NAMES[a.el]} is positive. It wants electrons, so an arrow never starts there.`;
  if (a.el === 'H') return 'Hydrogen has no spare electrons. Its electrons are in the bond, so start on the bond.';
  if (a.q < 0) return `The minus sign on ${NAMES[a.el]} is a formal charge, not a lone pair. Its electrons are in the bonds.`;
  return `That ${NAMES[a.el]} has no lone pair. Start on a lone pair or on a bond.`;
}
function whyWrong(m, u, hyps, step) {
  const eq = (ar) => { const s = srcOf(u.s); return s.length === ar.s.length && s.every((x) => ar.s.includes(x)); };
  const all = (step.v || [step.ar]).flat(), left = hyps.flatMap((h) => h.v.filter((_, q) => !h.used.includes(q))), okAll = all.filter(eq), okLeft = left.filter(eq);
  const b = u.s.t === 'b' ? m.B[D.key(u.s.i, u.s.j)] : null;
  if (!okAll.length) {
    if (b && b.o === 2 && all.some((ar) => ar.s.length === 2 && m.B[D.key(...ar.s)].o === 2)) return 'Right idea, but use a different double bond.';
    if (b) { const A = m.A[b.i], B2 = m.A[b.j]; if (A.el === 'C' && B2.el === 'C' && b.o === 1) return 'That carbon-carbon bond does not break here.'; return `The ${NAMES[A.el]}-${NAMES[B2.el]} bond does not move in this step.`; }
    const a = m.A[u.s.id], mt = a.nbr.find((n) => ['Al', 'Fe'].includes(m.A[n].el)); if (mt && all.some((ar) => ar.s.includes(mt))) return `Here, use the electrons in the ${NAMES[m.A[mt].el]}-${NAMES[a.el]} bond.`;
    return `That ${NAMES[a.el]} has electrons, but they do not move in this step.`;
  }
  if (!okLeft.length) return 'That pair is already used, or it does not fit with the arrows you drew. Another pair still has to move.';
  const ok = okLeft[0];
  if (u.d.t === 'b' || u.d.t === 'v') return 'Right electrons, wrong place. They do not go into that bond.';
  const a = m.A[u.d.id];
  if (b && (a.id === b.i || a.id === b.j)) return `Those electrons do not land on ${ok.d.length === 1 ? 'that ' : ''}${NAMES[a.el]}. ${ok.d.length === 2 ? 'They form a new bond instead.' : 'The other atom takes them.'}`;
  if (a.q < 0) return `That ${NAMES[a.el]} is already negative. It does not want more electrons.`;
  if (a.el === 'C' && !a.q && !all.some((ar) => ar.f === a.id)) return 'Right electrons, wrong carbon. That one would end up with five bonds.';
  if (a.el === 'H') return okLeft.some((ar) => m.A[ar.f].el === 'H') ? 'Right electrons, but not that hydrogen.' : 'Right electrons, but nothing takes a hydrogen in this step.';
  return 'Right electrons, wrong destination. Look for the atom that needs them.';
}
function drawRun(items, o) {
  let i = 0; const tot = { miss: 0, hints: 0, done: 0 }; const t0 = Date.now(); let ended = false;
  const next = () => { if (ended) return; if (i >= items.length || (o.limit && Date.now() - t0 > o.limit && i > 0)) { ended = true; o.end({ ...tot, n: i, items: items.slice(0, i) }); return; }
    const it = items[i]; playMech(byId[it.id], { ...it, label: o.label || `${i + 1} of ${items.length}`, k: i, n: items.length, timed: o.timed, quit: () => { if (o.limit && i > 0) { ended = true; o.end({ ...tot, n: i, items: items.slice(0, i) }); } else o.quit(); }, until: o.limit ? t0 + o.limit : 0,
      done: (r) => { grade(it.id, r.miss, r.hints, it.guided); it.r = r; tot.miss += r.miss; tot.hints += r.hints; tot.done++; i++; next(); } }); };
  next();
}
function playMech(M, o) {
  let k = 0, placed = [], hyps = [], tap = false, from = null, drag = false, over = null, miss = 0, hints = 0, hl = 0, phase = 'draw', m, st, fr, H, tries = 0, demoing = false;
  const steps = M.steps, blind = !!o.blind;
  show(`<div class="scr play">${bar(o.k, o.n, o.label)}<div style="padding:4px 20px 0"><h1 id="ttl"></h1><p class="sub" id="sub"></p></div><div class="board"><div class="cap"><span><b id="cond"></b></span><span id="cnt"></span></div><svg class="b" id="b" role="application" aria-label="Drawing board"></svg></div><div class="say" id="say" role="status"></div><div class="acts" id="acts"></div></div>`, '#10706c');
  const svg = $('#b'), say = (t, c = '') => { const e = $('#say'); e.className = 'say ' + c; e.innerHTML = '<span>' + fmt(t) + '</span>'; };
  on('[data-quit]', () => leave(o.quit));
  const step = () => steps[k], left = () => (hyps[0] ? hyps[0].v.filter((_, q) => !hyps[0].used.includes(q)) : []);
  const replay = () => { hyps = fresh(step()); placed.forEach((p) => { const h = p.demo ? hyps.flatMap((y) => y.v.map((ar, q) => ({ v: y.v, used: [...y.used, q], ar, q0: y.used.includes(q) })).filter((z) => !z.q0 && z.ar === p.ar)) : advance(hyps, p.u); if (h.length) { hyps = h; p.wrong = false; } else p.wrong = true; }); };
  function setup() {
    phase = 'draw'; placed = []; hyps = fresh(step()); tap = false; from = null; drag = false; hl = 0; tries = 0; st = step().st; m = D.analyse(st, M.ph); D.molecule(m); layoutBoard();
    $('#ttl').innerHTML = blind ? 'From memory' : o.guided ? fmt(M.name) : 'Where do the electrons go?'; $('#sub').innerHTML = fmt(blind || !o.guided ? M.title : M.tag);
    $('#cond').innerHTML = fmt(M.cond); paint(); count();
    if (o.guided && k === 0 && !S.seen) { say('Press on glowing electrons, drag to where they go, then let go.'); S.seen = 1; save(); }
    else say(blind ? 'Draw every arrow for this step, then check.' : o.guided ? step().hint : `Step ${k + 1}. This one needs ${step().ar.length} arrow${step().ar.length === 1 ? '' : 's'}.${step().ar[0].n === 1 ? ' These are fishhooks: one electron each.' : ''}`);
    buttons();
  }
  function layoutBoard() { const r = svg.getBoundingClientRect(), W = r.width || 360, HH = r.height || 260; fr = D.fit(phase === 'end' ? M.end : st, W, HH, 40, 1.6); svg.setAttribute('viewBox', `${fr.x} ${fr.y} ${fr.w} ${fr.h}`); H = hitters(m, Math.max(24, 32 / fr.s)); }
  const count = () => { $('#cnt').textContent = steps.length > 1 ? `Step ${k + 1} of ${steps.length}` : `${placed.length} of ${step().ar.length} arrows`; };
  function glowFor(ar) { if (ar.s.length === 2) { const a = m.A[ar.s[0]], b = m.A[ar.s[1]], t = 0.24; return `<path d="M${a.x + (b.x - a.x) * t} ${a.y + (b.y - a.y) * t}L${b.x - (b.x - a.x) * t} ${b.y - (b.y - a.y) * t}" stroke="#ffd23f" stroke-width="22" stroke-linecap="round"/>`; } const g = D.geom(m, ar).P; return `<circle cx="${g[0]}" cy="${g[1]}" r="15" fill="#ffd23f"/>`; }
  function paint() {
    let s = ''; const l = left();
    if (phase === 'draw' && !demoing && l.length && ((o.guided && !from) || hl >= 2)) s += glowFor(l[0]);
    if (phase === 'draw' && hl >= 3 && l.length) { const t = D.dstPt(m, l[0]).p; s += `<circle cx="${t[0]}" cy="${t[1]}" r="20" fill="none" stroke="#10706c" stroke-width="3.5" stroke-dasharray="5 5"/>`; }
    if (from) s += from.t === 'b' ? glowFor({ s: [from.i, from.j] }) : `<circle cx="${from.P[0]}" cy="${from.P[1]}" r="14" fill="#ffd23f"/>`;
    s += D.molecule(m) + placed.map((p) => D.arrowSvg(p.g, p.bad ? '#8a8f98' : D.RED)).join('') + '<g id="lv"></g>'; svg.innerHTML = s;
  }
  const pt = (e) => { const r = svg.getBoundingClientRect(); return [fr.x + (e.clientX - r.left) / r.width * fr.w, fr.y + (e.clientY - r.top) / r.height * fr.h]; };
  const news = () => { const seen = new Set(); return hyps.flatMap((h) => h.v.filter((a, q) => !h.used.includes(q) && a.d.length === 2 && !a.e)).filter((a) => { const z = D.key(...a.d); if (seen.has(z)) return false; seen.add(z); return true; }); };
  function live(p) {
    const g = svg.querySelector('#lv'); if (!g || !from) return; over = H.dst(p, from, news()); let s = '';
    if (over) { const q = over.t === 'a' ? [m.A[over.id].x, m.A[over.id].y] : over.t === 'b' ? D.mid(m, [over.i, over.j]) : D.mid(m, over.ar.d); s += `<circle cx="${q[0]}" cy="${q[1]}" r="${over.t === 'a' ? 19 : 13}" fill="none" stroke="#10706c" stroke-width="3.5"/>`; }
    g.innerHTML = s + D.live(from.P, p[0], p[1], step().ar[0].n) + `<circle cx="${p[0]}" cy="${p[1]}" r="7" fill="#0d2b2e" fill-opacity=".35"/>`;
  }
  let pid = null, p0 = null;
  svg.addEventListener('pointerdown', (e) => {
    if (phase !== 'draw' || demoing || pid !== null) return; e.preventDefault(); const p = pt(e);
    if (from) { const own = H.src(p); if (own && own.t === from.t && (own.t === 'a' ? own.id === from.id : own.t === 'b' && D.key(own.i, own.j) === D.key(from.i, from.j)) && own.d < 9) { from = null; tap = false; paint(); say('Put back. Pick any electrons to start again.'); return; } tap = true; pid = e.pointerId; try { svg.setPointerCapture(pid); } catch (x) { /* fine */ } p0 = null; drag = true; live(p); return; }
    tap = false; const h = H.src(p); if (!h) { say('Nothing there. Start on a lone pair or a bond.', 'bad'); return; }
    if (h.t === 'x') { say(whyNoStart(m.A[h.id]), 'bad'); return; }
    pid = e.pointerId; try { svg.setPointerCapture(pid); } catch (x) { /* fine */ }
    from = h; from.P = h.t === 'b' ? D.mid(m, [h.i, h.j]) : D.srcPt(m, [h.id], p); p0 = p; drag = true; paint(); live(p);
  });
  svg.addEventListener('pointermove', (e) => { if (drag && e.pointerId === pid) live(pt(e)); });
  const cancel = () => { pid = null; drag = false; from = null; if (phase === 'draw') paint(); };
  svg.addEventListener('pointercancel', (e) => { if (e.pointerId === pid) cancel(); });
  svg.addEventListener('pointerup', (e) => {
    if (e.pointerId !== pid) return; pid = null; if (!drag || !from) return; drag = false; const p = pt(e);
    if (p0 && Math.hypot(p[0] - p0[0], p[1] - p0[1]) * fr.s < 11) { paint(); say('Electrons picked up. Drag from there, or tap where they go.'); return; }
    let d = H.dst(p, from, news()); const src0 = from;
    if (d && !advance(hyps, { s: from, d }).length) { const lim = 24 / fr.s + 4; let b = null; Object.values(m.A).forEach((a) => { const q = Math.hypot(a.x - p[0], a.y - p[1]); if (q < lim && (!b || q < b.q) && d.t === 'b' && advance(hyps, { s: src0, d: { t: 'a', id: a.id } }).length) b = { q, id: a.id }; }); if (b) d = { t: 'a', id: b.id }; }
    if (tap && !(d && advance(hyps, { s: from, d }).length)) { const h = H.src(p); if (h && h.t !== 'x' && h.d < 14) { from = h; from.P = h.t === 'b' ? D.mid(m, [h.i, h.j]) : D.srcPt(m, [h.id], p); tap = false; paint(); say('Switched to these electrons. Now tap where they go.'); return; } }
    const u = { s: from, d }; from = null;
    if (!d) { paint(); say('That landed in empty space. End on an atom or a bond.'); return; }
    if (d.d !== undefined && u.s.t === 'b' && p0 && d.t === 'b' && D.key(d.i, d.j) === D.key(u.s.i, u.s.j)) { paint(); return; }
    drop(u);
  });
  function drop(u) {
    const nh = advance(hyps, u), n = step().ar[0].n;
    if (blind) {
      if (placed.length >= step().ar.length) { paint(); say('You have enough arrows. Check them, or undo one.'); return; }
      let ar = nh.length ? nh[0].ar : null;
      if (nh.length) hyps = nh;
      else { const s = srcOf(u.s); if (u.d.t === 'a') { const own = s.length === 2 && s.includes(u.d.id); ar = { s, d: own ? [u.d.id] : [s[0], u.d.id], f: u.d.id, n: own ? n : 2, e: 0 }; } else if (u.d.t === 'b') ar = { s, d: [u.d.i, u.d.j], f: u.d.i, n, e: 1 }; else ar = { ...u.d.ar, s }; }
      placed.push({ ar, g: D.geom(m, ar), wrong: !nh.length, u }); paint(); count(); say(`${placed.length} arrow${placed.length === 1 ? '' : 's'} drawn. Check when you think the step is complete.`); buttons(); return;
    }
    if (!nh.length) { miss++; tries++; paint(); let t = whyWrong(m, u, hyps, step()); if (tries >= 2 && !o.guided) t += ' Hint: ' + step().hint; say(t, 'bad'); return; }
    hyps = nh; placed.push({ ar: nh[0].ar, g: D.geom(m, nh[0].ar), u }); hl = 0; tries = 0; paint(); count();
    if (!left().length) solved(); else { say(left().length === 1 ? 'Right. One more arrow.' : `Right. ${left().length} more arrows.`, 'good'); buttons(); }
  }
  function check() {
    replay(); const w = placed.filter((p) => p.wrong), l = left();
    if (!w.length && !l.length) { solved(); return; } miss++; tries++;
    let t; if (w.length) { t = whyWrong(m, w[0].u, hyps, step()) + ' I removed the wrong one' + (w.length > 1 ? 's.' : '.'); placed = placed.filter((p) => !p.wrong); replay(); }
    else { const over5 = placed.some((p) => l.some((x) => x.s.length === 2 && x.s.includes(p.ar.f) && m.A[p.ar.f].el === 'C')); t = `Those are right, but ${l.length === 1 ? 'one arrow is' : l.length + ' arrows are'} missing.` + (over5 ? ' That carbon would have five bonds.' : ''); }
    if (tries >= 2) t += ' Hint: ' + step().hint; paint(); count(); say(t, 'bad'); buttons();
  }
  function solved() { phase = 'ok'; guard(); from = null; paint(); say(step().note, 'good'); buttons(); }
  function buttons() {
    const a = $('#acts');
    if (phase === 'draw') {
      a.innerHTML = `<button id="undo" ${placed.length ? '' : 'disabled'}>Undo</button><button id="hint">Hint</button>${blind ? `<button class="go" id="chk" ${placed.length ? '' : 'disabled'}>Check</button>` : `<button id="demo">Show me</button>`}`;
      $('#undo').onclick = () => { if (demoing) return; placed.pop(); replay(); from = null; paint(); count(); say('Last arrow removed.'); buttons(); };
      $('#hint').onclick = () => { if (demoing) return; from = null; if (!o.guided || hl >= 2) hints++; if (!hl) { hl = 1; say(step().hint); if (o.guided) hl = 2; } else if (hl === 1) { hl = 2; say('Start with the glowing electrons.'); } else { hl = 3; say('Drag from the glow to the dashed ring.'); } paint(); buttons(); };
      if (blind) $('#chk').onclick = check; else $('#demo').onclick = demo; return;
    }
    const last = k === steps.length - 1;
    a.innerHTML = `<button class="go" id="nx">${phase === 'end' ? 'Continue' : last ? 'See the product' : 'Next step'}</button>`;
    $('#nx').onclick = () => { if (phase === 'end') { o.done({ miss, hints }); return; } if (!last) { k++; setup(); return; } phase = 'end'; guard(); m = D.analyse(M.end, M.ph); layoutBoard(); svg.innerHTML = D.molecule(m); $('#ttl').innerHTML = 'Mechanism solved'; $('#sub').innerHTML = fmt(M.name + ', ' + M.tag); say(M.facts[Math.floor(Math.random() * M.facts.length)]); buttons(); };
    if (!$('.modal')) $('#nx').focus({ preventScroll: true });
  }
  function demo() {
    if (demoing) return; hints++; from = null; placed = placed.filter((p) => !p.wrong); const l = left(); if (calm()) { placed = hyps[0].v.map((ar) => ({ ar, g: D.geom(m, ar), demo: 1 })); count(); solved(); return; }
    demoing = true; paint(); let j = 0, t0 = 0; say(step().hint);
    let last = 0; const tick = (t) => { if (app.querySelector('.modal')) { if (t0) t0 += t - last; last = t; raf = requestAnimationFrame(tick); return; } last = t; if (!t0) t0 = t; const g = D.geom(m, l[j]), u = Math.min(1, Math.max(0, (t - t0 - 350) / 900)), q = u * u * (3 - 2 * u), v = 1 - q, x = v * v * g.P[0] + 2 * v * q * g.c[0] + q * q * g.E[0], y = v * v * g.P[1] + 2 * v * q * g.c[1] + q * q * g.E[1]; const e = svg.querySelector('#lv'); if (!e) return;
      e.innerHTML = D.live(g.P, x, y, l[j].n) + `<circle cx="${x}" cy="${y}" r="19" fill="#0d2b2e" fill-opacity=".18"/><circle cx="${x}" cy="${y}" r="8" fill="#0d2b2e"/>`;
      if (t - t0 > 1500) { placed.push({ ar: l[j], g, demo: 1 }); j++; t0 = t; paint(); count(); if (j >= l.length) { demoing = false; solved(); return; } } raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
  }
  const rs = () => { if (!svg.isConnected) { removeEventListener('resize', rs); return; } layoutBoard(); if (phase === 'end') svg.innerHTML = D.molecule(m); else paint(); }; addEventListener('resize', rs);
  if (o.timed) { let s = 0; const lim = 40 * steps.length; timers.push(setInterval(() => { if (phase === 'end') return; s++; const e = $('.bar b'); if (e) e.textContent = Math.max(0, lim - s) + ' s'; if (s === lim) { miss++; toast('Time is up. Finish it anyway.'); } }, 1000)); }
  if (o.until) { const c = () => { const e = $('#left'); if (e) { const s = Math.max(0, Math.ceil((o.until - Date.now()) / 1000)); e.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left, ${o.k} done`; } }; c(); timers.push(setInterval(c, 1000)); }
  setup();
}

/* ---------- level types ---------- */
const starsFor = (miss, hints, n) => (miss + hints * 0.7 === 0 ? 3 : miss + hints * 0.7 <= Math.max(2, n) ? 2 : 1);
function start(p, i) {
  const l = LV[p][i], quit = () => { shownPeak = p; climb(); }, win = (s, x) => { const old = S.lv[l.id] || 0; if (s) { S.lv[l.id] = Math.max(old, s); touchDay(); save(); } result({ s, name: l.name, again: () => start(p, i), next: s && i + 1 < LV[p].length ? () => start(p, i + 1) : null, back: quit, summit: s && !old && i === LV[p].length - 1 ? p : 0, ...x }); };
  if (l.t === 'learn') intro(byId[l.ms[0]], quit, () => drawRun([{ id: l.ms[0], guided: true }, { id: l.ms[0] }], { quit, end: (r) => win(starsFor(r.miss, r.hints, byId[l.ms[0]].steps.length - 1), { card: l.ms[0] }) }));
  else if (l.t === 'blind') drawRun(pick(l.ms, 3).map((id) => ({ id, blind: true })), { quit, end: (r) => win(starsFor(r.miss, r.hints, 3), { text: missLine(r) }) });
  else if (l.t === 'predict') predict([...new Set(l.ms), ...pick(mechs.filter((m) => m.p <= p && !l.ms.includes(m.id)).map((m) => m.id), 2)], quit, win);
  else if (l.t === 'fix') fixIt([...new Set(l.ms), pick(mechs.filter((m) => m.p === p && !l.ms.includes(m.id)).map((m) => m.id), 1)[0]], quit, win);
  else if (l.t === 'battle') battle(p, quit, win);
  else { const r = syn.filter((s) => s.p === p); summit(r[S.lv[l.id] ? Math.floor(Math.random() * r.length) : 0], quit, win); }
}
const missLine = (r) => { const b = r.items.filter((x) => x.r && (x.r.miss || x.r.hints)); return b.length ? 'Coming back soon: ' + [...new Set(b.map((x) => byId[x.id].name))].join(', ') + '.' : 'No arrow mistakes.'; };
function intro(M, quit, begin) {
  show(`<div class="scr">${bar(0, 2, 'New')}<div class="scroll pad"><h1>${fmt(M.name)}</h1><p style="font-weight:700;margin:4px 0 12px">${fmt(M.tag)}</p><div class="panel"><p style="font-weight:800">${fmt(M.title)}</p><p style="font-weight:700;color:var(--mute)">${fmt(M.cond)}</p><div style="height:170px;margin-top:6px">${D.picture(M.steps[0].st, 330, 170, { ph: M.ph, max: 1.3 })}</div></div><h2 style="margin:18px 0 10px">What to know</h2><ul class="facts">${M.facts.map((f) => `<li>${fmt(f)}</li>`).join('')}</ul><p style="margin:16px 0 4px;font-weight:700">You will draw it twice: once with a glow to guide you, then on your own.</p></div><div class="pad" style="padding-top:8px;padding-bottom:calc(14px + var(--bot));flex:none"><button class="btn" data-go>Draw it</button></div></div>`, peaks[M.p - 1].c);
  on('[data-quit]', quit); on('[data-go]', begin);
}
function rounds(list, one, quit, end) { let i = 0, wrong = 0; const nx = (bad) => { guard(); if (bad) wrong++; if (++i < list.length) one(list[i], i, list.length, nx); else end(wrong); }; one(list[0], 0, list.length, nx); }
const wrongStars = (w, n) => (w === 0 ? 3 : w === 1 ? 2 : w <= Math.ceil(n / 2) ? 1 : 0);
function predict(ids, quit, win) {
  rounds(shuffle(ids), (id, i, n, nx) => {
    const M = byId[id], os = shuffle([{ p: M.prod, ok: 1 }, ...M.wrong.map((p) => ({ p }))]);
    show(`<div class="scr play">${bar(i, n, `${i + 1} of ${n}`)}<div class="scroll" style="padding:4px 14px 14px"><h1 style="padding:0 6px">${M.ask || 'What is the main product?'}</h1><div class="panel" style="color:var(--ink);margin:10px 0 12px;padding:10px 14px"><p style="font-weight:800">${fmt(M.title)}</p><p style="font-weight:700;color:var(--mute);font-size:15px">${fmt(M.cond)}</p><div style="height:132px">${D.picture(M.steps[0].st, 330, 132, { ph: M.ph, max: 1.1 })}</div></div><div class="opts two">${os.map((x, k) => `<button class="opt pic" data-o="${k}" aria-label="Choice ${k + 1}">${D.picture(x.p, 160, 120, { css: 120, pad: 24 })}</button>`).join('')}</div></div><div id="ft"></div></div>`, '#10706c');
    on('[data-quit]', () => leave(quit));
    on('[data-o]', (e) => { if ($('#nx')) return; const ok = !!os[+e.dataset.o].ok; app.querySelectorAll('[data-o]').forEach((b) => { b.disabled = true; if (os[+b.dataset.o].ok) b.classList.add('ok'); }); if (!ok) e.classList.add('no'); after(ok, ok ? M.facts[0] : `${M.name}: ${M.facts[0]}`, () => nx(!ok)); });
  }, quit, (w) => win(wrongStars(w, ids.length), { text: w ? `${ids.length - w} of ${ids.length} right.` : 'Every product right.' }));
}
function after(ok, text, f) { guard(); const e = $('#ft'); e.innerHTML = `<div class="say ${ok ? 'good' : 'bad'}" role="status"><span>${ok ? 'Right. ' : 'Not quite. '}${fmt(text)}</span></div><div class="acts"><button class="go" id="nx">Continue</button></div>`; $('#nx').onclick = f; $('#nx').focus({ preventScroll: true }); const g = $('.opt.ok'); if (g) g.scrollIntoView({ block: 'nearest' }); }
function breakStep(id) {
  const M = byId[id], out = [];
  M.steps.forEach((s, k) => { if (s.ar[0].n !== 2 || s.ar.length < 2) return; const m = D.analyse(s.st, M.ph);
    s.ar.forEach((ar, q) => { const f = m.A[ar.f];
      if (ar.s.length === 1 && ar.d.length === 2 && !ar.e && f.e === 0) out.push({ k, q, ar: { s: [ar.f], d: [ar.f, ar.s[0]], f: ar.s[0], n: 2, e: 0 }, why: 0, text: 'It was drawn backwards. Electrons flow from the lone pair to the atom that needs them.' });
      if (ar.s.length === 2 && ar.d.length === 1) { const lg = m.A[ar.d[0]], o = m.A[ar.s.find((i) => i !== ar.d[0])]; if (['Br', 'Cl', 'I', 'O', 'N'].includes(lg.el) && ['C', 'H'].includes(o.el)) out.push({ k, q, ar: { s: ar.s, d: [o.id], f: o.id, n: 2, e: 0 }, why: 1, text: `The bond electrons go to ${NAMES[lg.el]}, which holds them far better than ${NAMES[o.el]}.` }); } }); });
  return out.length ? out[Math.floor(Math.random() * out.length)] : null;
}
function fixIt(ids, quit, win) {
  const list = ids.filter((id) => id && breakStep(id)); while (list.length < 3) { const c = pick(mechs.filter((m) => m.p <= byId[ids[0]].p && !list.includes(m.id) && breakStep(m.id)).map((m) => m.id), 1)[0]; list.push(c); }
  const WHY = ['It starts where there are no electrons', 'It points to the wrong atom', 'Nothing, that arrow is fine'];
  rounds(list, (id, i, n, nx) => {
    const M = byId[id], z = breakStep(id), s = M.steps[z.k], m = D.analyse(s.st, M.ph), body = D.molecule(m), ars = s.ar.map((a, q) => (q === z.q ? z.ar : a)), gs = ars.map((a) => D.geom(m, a)), ab = 'ABCDEF'; let sel = -1, why = -1, done = false, f;
    const pts = gs.map((g) => { const h = [(g.P[0] + g.E[0]) / 2, (g.P[1] + g.E[1]) / 2], d = [g.mid[0] - h[0], g.mid[1] - h[1]], l = Math.hypot(...d) || 1; return [g.mid[0] + d[0] / l * 21, g.mid[1] + d[1] / l * 21]; }); const trail = gs.flatMap((g) => [0.15, 0.35, 0.5, 0.65, 0.85, 1].map((t) => [(1 - t) ** 2 * g.P[0] + 2 * t * (1 - t) * g.c[0] + t * t * g.E[0], (1 - t) ** 2 * g.P[1] + 2 * t * (1 - t) * g.c[1] + t * t * g.E[1]])); for (let r = 0; r < 40; r++) pts.forEach((p, a) => { const push = (x, y, need) => { const d = Math.hypot(p[0] - x, p[1] - y) || 0.1; if (d < need) { p[0] += (p[0] - x) / d * (need - d) * 0.5 + 0.1; p[1] += (p[1] - y) / d * (need - d) * 0.5; } }; pts.forEach((q, b) => { if (b !== a) push(q[0], q[1], 32); }); Object.values(m.A).forEach((q) => push(q.x, q.y, q.lab ? 33 : 20)); trail.forEach((q) => push(q[0], q[1], 19)); });
    f = D.fit({ a: [...s.st.a, ...pts.map((p) => [0, 'C', p[0], p[1], 0])] }, 360, 280, 30, 1.5);
    show(`<div class="scr play">${bar(i, n, `${i + 1} of ${n}`)}<div style="padding:4px 20px 0"><h1>One arrow is wrong</h1><p class="sub">${fmt(M.title)}</p></div><div class="board"><div class="cap"><b>Tap the bad arrow</b><span>${fmt(M.cond)}</span></div><svg class="b" id="b" viewBox="${f.x} ${f.y} ${f.w} ${f.h}"></svg></div><div id="q" style="padding:10px 14px 0"></div><div id="ft"><div class="acts"><button class="go" id="ck" disabled>Check</button></div></div></div>`, '#b8452c');
    const svg = $('#b'), draw = () => { svg.innerHTML = body + gs.map((g, q) => D.arrowSvg(g, q === sel ? '#0b7a4b' : D.RED)).join('') + pts.map((p, q) => `<g data-a="${q}" style="cursor:pointer"><circle cx="${p[0]}" cy="${p[1]}" r="24" fill="transparent"/><circle cx="${p[0]}" cy="${p[1]}" r="13" fill="${q === sel ? '#ffd23f' : '#fff'}" stroke="#0d2b2e" stroke-width="2.4"/><text x="${p[0]}" y="${p[1] + 5.5}" text-anchor="middle" font-size="15" font-weight="800" font-family="'Nunito Sans',sans-serif" fill="#0d2b2e">${ab[q]}</text></g>`).join(''); svg.querySelectorAll('[data-a]').forEach((e) => e.addEventListener('click', () => { if (done) return; sel = +e.dataset.a; draw(); ask(); })); };
    const ask = () => { $('#q').innerHTML = `<div class="seg" style="margin-bottom:9px;color:var(--ink)">${ars.map((_, q) => `<button data-s="${q}" aria-pressed="${q === sel}">Arrow ${ab[q]}</button>`).join('')}</div>${sel < 0 ? '' : `<div class="opts">${WHY.slice(0, 2).map((t, q) => `<button class="opt ${why === q ? 'sel' : ''}" data-w="${q}" style="min-height:46px">${t}</button>`).join('')}</div>`}`; on('[data-s]', (e) => { sel = +e.dataset.s; draw(); ask(); }); on('[data-w]', (e) => { why = +e.dataset.w; ask(); }); $('#ck').disabled = sel < 0 || why < 0; $('#ck').onclick = () => { done = true; const ok = sel === z.q && (why === z.why || z.why === 0); gs[z.q] = D.geom(m, s.ar[z.q]); sel = z.q; draw(); $('#q').innerHTML = ''; after(ok, (ok ? '' : `Arrow ${ab[z.q]} was the bad one. `) + z.text + ' The fixed arrow is green.', () => nx(!ok)); }; };
    draw(); ask(); on('[data-quit]', () => leave(quit));
  }, quit, (w) => win(wrongStars(w, 3), { text: w ? `${3 - w} of 3 found.` : 'You caught every one.' }));
}
function battle(p, quit, win) {
  const own = quiz.filter((q) => q.p === p), old = p > 1 ? pick(quiz.filter((q) => q.p < p), 2) : [], list = shuffle([...pick(own, 6), ...old]), N = list.length; let hp = N, wrong = 0;
  rounds(list, (Q, i, n, nx) => {
    const os = Q.o.map((t, k) => ({ t, ok: k === Q.a })), h = (x) => 128 - 104 * x / N, lim = 30; let over = false;
    const hill = (x) => `<path d="M0 134H70C150 134 150 ${h(x)} 195 ${h(x)}C240 ${h(x)} 250 144 330 144H390V160H0Z" fill="#ff5a3c"/>`;
    show(`<div class="scr play">${bar(i, n, 'Boss')}<div style="padding:4px 20px 0"><h1>Lower the barrier</h1><p class="sub">Each right answer drops the energy hill.</p></div><svg viewBox="0 0 390 158" style="width:100%;flex:0 1 150px;min-height:80px" preserveAspectRatio="none" role="img" aria-label="Energy barrier, ${hp} of ${N} left"><path d="M0 134H70C150 134 150 24 195 24C240 24 250 144 330 144H390" fill="none" stroke="#7fa9a8" stroke-width="3" stroke-dasharray="6 8"/><g id="hill">${hill(hp)}</g><circle cx="44" cy="121" r="12" fill="#ffd23f"/></svg><div class="scroll q" style="background:#fff;color:var(--ink);padding:14px 18px;border-radius:26px 26px 0 0">${S.set.timers ? '<div class="timer" style="margin-bottom:10px"><i id="tm"></i></div>' : ''}${Q.pic ? `<div style="display:flex;align-items:center;gap:10px"><div style="width:56%;height:104px">${D.picture(Q.pic, 190, 104, { max: 1.1 })}</div><p style="flex:1;font-weight:700;text-align:right">${fmt(Q.cond)}</p></div>` : ''}<h2 style="margin:6px 0 10px">${fmt(Q.q)}</h2><div class="opts ${os.length !== 3 && os.every((x) => x.t.length < 16) ? 'two' : ''}">${os.map((x, k) => `<button class="opt" data-o="${k}">${fmt(x.t)}</button>`).join('')}</div></div><div id="ft" style="background:#fff;color:var(--ink)"></div></div>`, '#0d2b2e');
    on('[data-quit]', () => leave(quit));
    const fin = (ok, msg) => { if (over) return; over = true; app.querySelectorAll('[data-o]').forEach((b) => { b.disabled = true; if (os[+b.dataset.o].ok) b.classList.add('ok'); }); if (ok) { hp--; $('#hill').innerHTML = hill(hp); } else wrong++; after(ok, msg + Q.why, () => nx(!ok)); };
    on('[data-o]', (e) => { const ok = os[+e.dataset.o].ok; if (!ok && !over) e.classList.add('no'); fin(ok, ''); });
    if (S.set.timers) { const t0 = Date.now(); timers.push(setInterval(() => { if (over) return; const l = 1 - (Date.now() - t0) / 1000 / lim, e = $('#tm'); if (e) e.style.width = Math.max(0, l * 100) + '%'; if (l <= 0) fin(false, 'Time ran out. '); }, 200)); }
  }, quit, (w) => win(w === 0 ? 3 : w <= N / 4 ? 2 : w <= N / 2 ? 1 : 0, { text: `${N - w} of ${N} right.${w > N / 2 ? ' You need at least half. Try again.' : ''}` }));
}
function summit(R, quit, win) {
  let n = 0, wrong = 0, msg = ''; const opts = shuffle([...new Set([...R.steps.map((s) => s.r), ...R.dec])]);
  const draw = () => {
    const fin = n >= R.steps.length, small = R.steps.length > 3;
    show(`<div class="scr play">${bar(n, R.steps.length, 'Summit')}<div style="padding:2px 20px 8px"><h1>${esc(R.name)}</h1></div>${fin ? '' : `<div style="padding:0 18px 6px"><div class="mol goal"><div class="m">${D.picture(R.steps[R.steps.length - 1].pic, 170, 66, { max: 0.85, pad: 20 })}</div><span>${esc(R.steps[R.steps.length - 1].pn)}<br>Target</span></div></div>`}<div class="scroll" id="rt" style="padding:4px 18px 10px"><div class="mol"><div class="m">${D.picture(R.sp, 170, 66, { max: 0.85, pad: 20 })}</div><span>${esc(R.sn)}<br>Start</span></div>${R.steps.map((s, i) => { const lastS = i === R.steps.length - 1, open = i < n; if (lastS && !fin) return `<div class="rx ${i === n ? 'cur' : ''}"><svg width="16" height="26" viewBox="0 0 18 30" aria-hidden="true"><path d="M9 2v24M2 19l7 8 7-8" fill="none" stroke="#ffd23f" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>${i === n ? 'Pick the last reagent to reach the target' : 'Step ' + (i + 1) + ' reaches the target'}</div>`; return `<div class="rx ${i === n ? 'cur' : ''}"><svg width="16" height="26" viewBox="0 0 18 30" aria-hidden="true"><path d="M9 2v24M2 19l7 8 7-8" fill="none" stroke="#ffd23f" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>${i < n ? esc(reag[s.r][0]) : i === n ? 'Pick a reagent below' : 'Step ' + (i + 1)}</div><div class="mol ${lastS ? 'goal' : ''}">${open ? `<div class="m">${D.picture(s.pic, 170, 66, { max: 0.85, pad: 20 })}</div><span>${esc(s.pn)}${lastS ? '<br>Target' : ''}</span>` : '<b style="font:700 28px Fredoka">?</b>'}</div>`; }).join('')}</div><div class="say ${msg[0] === '!' ? 'bad' : fin ? 'good' : ''}" role="status" style="min-height:62px"><span>${fmt(msg.replace(/^!/, '') || (n ? '' : 'Work backward from the target. ') + `Which reagent comes ${n ? 'next' : 'first'}?`)}</span></div><div style="padding:10px 14px calc(12px + var(--bot))">${fin ? '<button class="btn" id="pv">Draw the arrows</button>' : `<div class="reags">${opts.map((r) => `<button data-r="${r}">${esc(reag[r][0])}</button>`).join('')}<button data-h style="background:rgba(255,255,255,.16);color:#fff">Hint</button></div>`}</div></div>`, '#0d2b2e');
    on('[data-quit]', () => leave(quit)); const sc = $('#rt'), cur = $('.rx.cur'); if (small) sc.scrollTop = cur ? cur.offsetTop - sc.offsetTop - 90 : sc.scrollHeight;
    on('[data-r]', (e) => { const r = e.dataset.r, s = R.steps[n]; if (r === s.r || s.alt.includes(r)) { n++; msg = n < R.steps.length ? `Right, that gives ${s.pn}. What comes next?` : 'Route solved. Now draw the mechanism behind each step.'; } else { wrong++; msg = `!${reag[r][1]} That is not what you need here. ${s.h}`; } draw(); });
    on('[data-h]', () => { wrong += 0.5; msg = R.steps[n].h; draw(); });
    if (fin) $('#pv').onclick = () => { const ids = [...new Set(R.steps.map((s) => s.m).filter(Boolean))]; drawRun(ids.map((id) => ({ id })), { quit, end: (r) => win(starsFor(r.miss + wrong, r.hints, ids.length + 1), { text: `${wrong >= 1 ? `${Math.ceil(wrong)} wrong turn${wrong > 1 ? 's' : ''} or hints on the route. ` : wrong ? 'One hint on the route. ' : 'Clean route. '}${missLine(r)}` }) }); };
  }; draw();
}
function result(r) {
  guard();
  const pic = r.card ? byId[r.card] : null, S3 = (f) => `<svg width="${f[1]}" height="${f[1]}" viewBox="-34 -34 68 68" aria-hidden="true"><path d="M0 -30L9 -10L30 -8L14 7L19 28L0 17L-19 28L-14 7L-30 -8L-9 -10Z" fill="${f[0] ? '#ff5a3c' : '#fff'}" stroke="#0d2b2e" stroke-width="4" stroke-linejoin="round"/></svg>`;
  show(`<div class="scr res"><div class="scroll pad" style="padding-top:28px"><h1>${r.s ? (r.summit ? `Peak ${r.summit} complete` : pic ? 'Mechanism solved' : 'Level complete') : 'Not this time'}</h1><div class="stars" role="img" aria-label="${r.s} of 3 stars">${[0, 1, 2].map((i) => S3([i < r.s, i === 1 ? 84 : 66])).join('')}</div>${r.text ? `<p style="font-weight:700;margin-top:10px">${fmt(r.text)}</p>` : ''}${pic ? `<div class="cardbig"><h2 style="font-size:23px">${fmt(pic.name)}</h2><p style="font-weight:800;color:var(--mute)">${fmt(pic.tag)}</p><div style="height:110px">${D.picture(pic.prod, 280, 110, { max: 1.1, ph: pic.ph })}</div><ul class="facts" style="font-size:15.5px">${pic.facts.map((f) => `<li>${fmt(f)}</li>`).join('')}</ul></div>` : ''}</div><div class="pad" style="display:grid;gap:8px;padding-bottom:calc(14px + var(--bot));flex:none">${r.next ? '<button class="btn dark" data-n>Next level</button>' : ''}${r.summit && r.summit < 7 ? '<button class="btn dark" data-pk>Go to the next peak</button>' : ''}<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${r.again ? '<button class="btn white" data-a>Play again</button>' : ''}<button class="btn white" data-b ${r.again ? '' : 'style="grid-column:span 2"'}>Done</button></div></div></div>`, '#ffd23f');
  on('[data-n]', r.next || (() => {})); on('[data-a]', r.again || (() => {})); on('[data-b]', r.back); on('[data-pk]', () => { shownPeak = r.summit + 1; climb(); });
}
function fiveMin() {
  let l = due(); if (l.length < 6) l = [...l, ...shuffle(mechs.filter((m) => S.cards[m.id] && !l.includes(m)))]; l = l.slice(0, 8); if (!l.length) { toast('Learn a mechanism first.'); return; }
  const back = () => { shownPeak = 0; climb(); }; drawRun(l.map((m) => ({ id: m.id })), { quit: back, limit: 3e5, end: (r) => result({ s: starsFor(r.miss, r.hints, r.n), text: `${r.n} reviewed. ${missLine(r)}`, back }) });
}

/* ---------- free play ---------- */
const F = { on: new Set(), len: '5', help: 'hints' };
function free() {
  view = 'free'; if (!F.init) { F.init = 1; (due().length ? due() : mechs.slice(0, 3)).slice(0, 6).forEach((m) => F.on.add(m.id)); }
  const n = F.on.size, seg = (k, l) => `<div class="seg">${l.map(([v, t]) => `<button data-k="${k}" data-v="${v}" aria-pressed="${F[k] === v}">${t}</button>`).join('')}</div>`;
  
  show(`<div class="scr"><div class="scroll pad"><h1>Free play</h1><p style="font-weight:600;margin:4px 0 12px">Pick anything. Nothing is locked here.</p><div style="display:flex;gap:8px;flex-wrap:wrap">${[['due', `Due (${due().length})`], ['weak', `Weak spots (${weak().length})`], ['all', 'Everything'], ['none', 'Clear']].map(([k, t]) => `<button class="chip" style="background:#fff" data-set2="${k}">${t}</button>`).join('')}</div>${peaks.map((p) => `<div style="display:flex;justify-content:space-between;align-items:center;margin:14px 0 6px"><h2>${esc(p.name)}</h2><button class="link" data-all="${p.n}" style="font-size:14.5px">${mechs.filter((m) => m.p === p.n).every((m) => F.on.has(m.id)) ? 'Remove all' : 'Add all'}</button></div><div class="chips">${mechs.filter((m) => m.p === p.n).map((m) => `<button class="chip" data-m="${m.id}" aria-pressed="${F.on.has(m.id)}">${fmt(m.name)}</button>`).join('')}</div>`).join('')}<div style="height:12px"></div></div><div style="padding:10px 16px;display:grid;gap:8px;flex:none;background:#ff8a66">${seg('len', [['5', '5 min'], ['15', '15 min'], ['one', 'Each once']])}${seg('help', [['glow', 'Guided'], ['hints', 'Hints on'], ['blind', 'From memory'], ['timed', 'Timed']])}<button class="btn dark" data-go ${n ? '' : 'disabled'}>${n ? `Practice ${n} mechanism${n === 1 ? '' : 's'}` : 'Pick at least one'}</button></div>${tabs('free')}</div>`, '#ff8a66');
  bindTabs(); $('.scroll').scrollTop = F.top || 0; const re = () => { F.top = $('.scroll').scrollTop; free(); };
  on('[data-m]', (e) => { const id = e.dataset.m; if (F.on.has(id)) F.on.delete(id); else F.on.add(id); re(); });
  on('[data-k]', (e) => { F[e.dataset.k] = e.dataset.v; re(); });
  on('[data-all]', (e) => { const l = mechs.filter((m) => m.p === +e.dataset.all), a = l.every((m) => F.on.has(m.id)); l.forEach((m) => (a ? F.on.delete(m.id) : F.on.add(m.id))); re(); });
  on('[data-set2]', (e) => { const k = e.dataset.set2, l = k === 'due' ? due() : k === 'weak' ? weak() : k === 'all' ? mechs : []; if (!l.length && k !== 'none') { toast(k === 'due' ? 'Nothing is due right now.' : 'No weak spots yet.'); return; } F.on = new Set(l.map((m) => m.id)); re(); });
  on('[data-go]', () => { const ids = shuffle([...F.on]), mk = (id) => ({ id, guided: F.help === 'glow', blind: F.help === 'blind' }); let items = ids.map(mk); const lim = F.len === 'one' ? 0 : +F.len * 6e4; if (lim) while (items.length < 40) { let nx = shuffle(ids); if (ids.length > 1 && nx[0] === items[items.length - 1].id) nx = [...nx.slice(1), nx[0]]; items = items.concat(nx.map(mk)); } const back = () => go('free'); let c = 0; drawRun(items, { quit: back, limit: lim, timed: F.help === 'timed', label: lim ? 'Free play' : '', end: (r) => result({ s: starsFor(r.miss, r.hints, r.n), text: `${r.n} drawn. ${missLine(r)}`, back }) }); });
}

/* ---------- cards ---------- */
function cards() {
  view = 'cards'; const got = Object.keys(S.cards).length, gold = mechs.filter((m) => rank(m.id)[1] === 3).length;
  show(`<div class="scr"><div class="scroll pad"><h1 style="color:#fff">Your cards</h1><p style="color:#fff;font-weight:600;margin:4px 0 14px">${got} of ${mechs.length} learned, ${gold} gold. Tap any card to read the full mechanism.</p>${peaks.map((p) => `<h2 style="color:#fff;margin:18px 0 10px">${p.n}. ${esc(p.name)}</h2><div class="cards">${mechs.filter((m) => m.p === p.n).map((m) => { const r = rank(m.id); return `<button class="card ${r[1] ? '' : 'new'}" data-c="${m.id}" style="--c:${['#c4d5d2', '#ffb7a3', '#a9b8c4', '#ffd23f'][r[1]]}"><span class="art">${D.picture(m.prod, 160, 92, { css: 92, max: 0.8, pad: 22, ph: m.ph })}</span><span class="tx"><h3>${fmt(m.name)}</h3><small>${fmt(m.tag)}<br>${r[0]}${r[1] ? ', ' + dueText(m.id) : ''}</small></span></button>`; }).join('')}</div>`).join('')}</div>${tabs('cards')}</div>`, '#10706c');
  bindTabs(); if (cards.top) $('.scroll').scrollTop = cards.top; on('[data-c]', (e) => { cards.top = $('.scroll').scrollTop; detail(byId[e.dataset.c]); });
}
function detail(M) {
  const r = rank(M.id);
  show(`<div class="scr"><div class="bar"><button class="x" data-quit aria-label="Back to cards">${X}</button><b style="flex:1">${r[0]}${r[1] ? ', ' + dueText(M.id) : ''}</b></div><div class="scroll pad" style="padding-top:4px"><h1>${fmt(M.name)}</h1><p style="font-weight:700;margin-top:4px">${fmt(M.tag)}</p><p style="font-weight:600">${fmt(M.title)}. ${fmt(M.cond)}</p><ul class="facts" style="margin-top:14px">${M.facts.map((f) => `<li>${fmt(f)}</li>`).join('')}</ul>${M.steps.map((s, i) => `<div class="film"><p>${M.steps.length > 1 ? `Step ${i + 1}. ` : ''}${fmt(s.note)}</p><div style="height:216px">${D.picture(s.st, 330, 216, { arrows: s.ar, ph: M.ph, pad: 40, max: 1.3 })}</div></div>`).join('')}<div class="film"><p>Product</p><div style="height:180px">${D.picture(M.end, 330, 180, { ph: M.ph, pad: 36, max: 1.3 })}</div></div></div><div class="pad" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;flex:none;padding-top:10px;padding-bottom:calc(14px + var(--bot))"><button class="btn white" data-g>Guided</button><button class="btn dark" data-p>Practice it</button></div></div>`, peaks[M.p - 1].c);
  const back = () => detail(M), run = (g) => drawRun([{ id: M.id, guided: g }], { quit: back, end: (q) => result({ s: starsFor(q.miss, q.hints, M.steps.length - 1), card: M.id, back }) });
  on('[data-quit]', () => cards()); on('[data-g]', () => run(true)); on('[data-p]', () => run(false));
}

/* ---------- settings ---------- */
function settings() {
  const code = () => btoa(unescape(encodeURIComponent(JSON.stringify(S))));
  show(`<div class="scr"><div class="bar"><button class="x" data-quit aria-label="Back">${X}</button><b style="flex:1">Settings</b></div><div class="scroll pad"><div class="panel"><div class="row"><span>Unlock every level</span><button class="sw" role="switch" aria-label="Unlock every level" aria-checked="${S.set.open}" data-t="open"></button></div><div class="row"><span>Timer in boss battles</span><button class="sw" role="switch" aria-label="Timer in boss battles" aria-checked="${S.set.timers}" data-t="timers"></button></div></div><div class="panel"><h2>Back up your progress</h2><p style="margin:6px 0 10px">Progress stays on this phone. Copy this code somewhere safe, such as Notes. Paste it below to restore it or move it to another phone.</p>${storeOk ? '' : '<p style="font-weight:800;color:var(--red);margin-bottom:8px">This browser is not saving progress. Copy the code before you close the app.</p>'}<button class="btn dark" data-copy>Copy backup code</button><textarea id="bk" aria-label="Backup code" placeholder="Paste a backup code here" style="margin-top:10px"></textarea><button class="btn sun" data-restore style="margin-top:8px">Restore from code</button></div><div class="panel"><h2>How reviews work</h2><p style="margin-top:6px">A new mechanism comes back tomorrow. Each clean review pushes it further out: 3, 7, 14, 30, then 60 days. A mistake or a hint brings it back tomorrow. Gold means three clean reviews in a row.</p></div><div class="panel"><h2>About the answers</h2><p style="margin-top:6px">Every arrow was checked by counting electrons and charges, and every product was compared with the expected one. Some mechanisms are simplified for learning. If your professor teaches a step differently, go with your class.</p></div><button class="link" data-wipe style="margin:14px auto;display:block">Erase all progress</button></div></div>`, '#dfeae8');
  on('[data-quit]', () => go('peaks')); on('[data-t]', (e) => { const k = e.dataset.t; S.set[k] = !S.set[k]; e.setAttribute('aria-checked', S.set[k]); save(); });
  on('[data-copy]', async () => { const c = code(); try { await navigator.clipboard.writeText(c); toast('Backup code copied.'); } catch (e) { const t = $('#bk'); t.value = c; t.select(); toast('Select the code and copy it.'); } });
  on('[data-restore]', () => { try { const o = clean(JSON.parse(decodeURIComponent(escape(atob($('#bk').value.trim()))))); if (!Object.keys(o.lv).length && !Object.keys(o.cards).length) throw 0; S = merge(S, o); save(); toast('Progress restored.'); settings(); } catch (e) { toast('That code did not work.'); } });
  on('[data-wipe]', () => modal('Erase all progress?', 'This removes every star and card. It cannot be undone.', [['Keep my progress', null, 'dark'], ['Erase everything', () => { S = blank(); save(); shownPeak = 0; climb(); }]]));
}
window.__orgo = { DATA: window.DATA, state: () => S, set: (o) => { S = clean(o); save(); }, start, LV, go, breakStep, playMech, drawRun, summit, battle, detail, syn };
climb();
if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.claude) navigator.serviceWorker.register('sw.js').catch(() => {});
}
