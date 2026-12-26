/* Molecule drawing. A state is {a:[[id,el,x,y,h,charge,nb]], b:[[i,j,order]], w:[[center,other,'w'|'h']]} */
(function (root) {
const INK = '#0d2b2e', RED = '#d93a1c', TAU = Math.PI * 2;
const n1 = (v) => Math.round(v * 10) / 10;
const adiff = (a, b) => { let d = Math.abs(a - b) % TAU; return d > Math.PI ? TAU - d : d; };
const key = (i, j) => (i < j ? i + '-' + j : j + '-' + i);
function analyse(st, ph) {
  const A = {}, B = {}, nb = {};
  st.a.forEach(([id, el, x, y, h, q, e]) => { A[id] = { id, el, x, y, h, q, e, nbr: [] }; });
  st.b.forEach(([i, j, o]) => { B[key(i, j)] = { i, j, o }; A[i].nbr.push(j); A[j].nbr.push(i); });
  (st.w || []).forEach(([c, x, t]) => { const b = B[key(c, x)]; if (b) { b.w = t; b.c = c; b.x = x; } });
  const frag = (id) => { const s = new Set([id]), q = [id]; while (q.length) for (const n of A[q.pop()].nbr) if (!s.has(n)) { s.add(n); q.push(n); } return s; };
  for (const id in A) {
    const a = A[id], f = frag(+id); let heavy = 0; f.forEach((i) => { if (A[i].el !== 'H') heavy++; });
    const metal = a.nbr.some((n) => ['Mg', 'P', 'Li'].includes(A[n].el)) && a.nbr.filter((n) => A[n].el !== 'H').length === 1;
    const dbl = a.nbr.filter((n) => B[key(a.id, n)].o === 2).length === 2;
    const trip = a.nbr.some((n) => B[key(a.id, n)].o === 3 && A[n].el !== 'C');
    a.lab = a.el !== 'C' || heavy <= 2 || (metal && a.el === 'C') || dbl || (trip && heavy <= 2) || (a.q !== 0 && a.e >= 2 && a.nbr.length <= 1);
    a.ph = (ph || []).includes(+id);
    const ang = a.nbr.map((n) => Math.atan2(A[n].y - a.y, A[n].x - a.x));
    a.occ = ang.slice();
    if (a.lab && a.h) {
      const L = ang.some((t) => Math.cos(t) < -0.35), R = ang.some((t) => Math.cos(t) > 0.35);
      a.side = R && !L ? 'l' : R && L ? (ang.reduce((s, t) => s + Math.sin(t), 0) > 0 ? 'u' : 'd') : 'r';
      if (a.side === 'r' && !a.nbr.length && ['O', 'S', 'F', 'Cl', 'Br', 'I'].includes(a.el)) a.side = 'l';
      if (a.nbr.length === 1 && Math.abs(Math.cos(ang[0])) <= 0.35 && a.el === 'O') a.side = 'r';
      a.occ.push({ l: Math.PI, r: 0, u: -Math.PI / 2, d: Math.PI / 2 }[a.side]);
      if (a.ph) a.occ.push(a.side === 'l' ? Math.PI : 0);
    }
    const pick = (pref) => {
      let best = 0, bs = -9;
      for (let k = 0; k < 24; k++) { const t = k * TAU / 24 - Math.PI; let m = Math.PI; a.occ.forEach((o) => { m = Math.min(m, adiff(o, t)); });
        const s = Math.min(m, 1.6) + (pref ? 0.25 * Math.cos(t - pref) : 0) + (k % 6 === 0 ? 0.06 : 0); if (s > bs) { bs = s; best = t; } }
      a.occ.push(best); return best;
    };
    a.lp = [];
    const pairs = Math.floor(a.e / 2);
    if (a.el !== 'H' || a.e) for (let k = 0; k < pairs; k++) a.lp.push(pick(0));
    if (a.e % 2) a.rad = pick(0);
    if (a.q) a.qa = pick(-Math.PI / 4);
  }
  return { A, B };
}
function box(st, pad = 34) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  st.a.forEach(([, el, x, y, h]) => { const w = el !== 'C' && h ? 16 : 0; x0 = Math.min(x0, x - w); x1 = Math.max(x1, x + w); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  return [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad];
}
function fit(st, W, H, pad = 38, max = 1.45) {
  const [x, y, w, h] = box(st, pad), s = Math.min(W / w, H / h, max), vw = W / s, vh = H / s;
  return { x: x - (vw - w) / 2, y: y - (vh - h) / 2, w: vw, h: vh, s };
}
const rOf = (a) => (a.lab ? (a.el.length > 1 ? 17 : 13.5) : 0);
function molecule(m, o = {}) {
  const { A, B } = m; let s = ''; const ink = o.ink || INK, bg = o.bg || '#fff';
  const line = (x1, y1, x2, y2) => `<path d="M${n1(x1)} ${n1(y1)}L${n1(x2)} ${n1(y2)}" stroke="${ink}" stroke-width="3.4" stroke-linecap="round" fill="none"/>`;
  for (const k in B) {
    const b = B[k], p = A[b.w ? b.c : b.i], q = A[b.w ? b.x : b.j]; const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
    let r1 = rOf(p), r2 = rOf(q); 
    if (p.lab && p.h && p.side === 'r' && ux > 0.8) r1 += 12; if (q.lab && q.h && q.side === 'r' && ux < -0.8) r2 += 12;
    const x1 = p.x + ux * r1, y1 = p.y + uy * r1, x2 = q.x - ux * r2, y2 = q.y - uy * r2, nx = -uy, ny = ux;
    if (b.w === 'w') { s += `<polygon points="${n1(x1)},${n1(y1)} ${n1(x2 + nx * 6)},${n1(y2 + ny * 6)} ${n1(x2 - nx * 6)},${n1(y2 - ny * 6)}" fill="${ink}"/>`; continue; }
    if (b.w === 'h') { for (let i = 1; i <= 6; i++) { const t = i / 6, w = 1 + 5.5 * t, cx = x1 + (x2 - x1) * t, cy = y1 + (y2 - y1) * t; s += `<path d="M${n1(cx + nx * w)} ${n1(cy + ny * w)}L${n1(cx - nx * w)} ${n1(cy - ny * w)}" stroke="${ink}" stroke-width="2.6"/>`; } continue; }
    if (b.o === 1) s += line(x1, y1, x2, y2);
    else if (b.o === 3) { s += line(x1, y1, x2, y2); for (const d of [6.5, -6.5]) s += line(x1 + nx * d, y1 + ny * d, x2 + nx * d, y2 + ny * d); }
    else {
      const tP = p.nbr.length === 1, tQ = q.nbr.length === 1;
      let sd = 0; const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
      const wt = (r, from) => r.nbr.forEach((i) => { if (i === from) return; const c = (A[i].x - mx) * nx + (A[i].y - my) * ny; sd += Math.sign(c) * (A[i].el === 'H' ? 0.4 : 1) + 0.001 * c; });
      wt(p, q.id); wt(q, p.id);
      const ring = b.ring === undefined ? (b.ring = inRing(m, b.i, b.j)) : b.ring;
      if (ring) { const c = ring; sd = (c[0] - mx) * nx + (c[1] - my) * ny; }
      if ((tP && p.lab) || (tQ && q.lab)) { if (!ring) { for (const d of [3.8, -3.8]) s += line(x1 + nx * d, y1 + ny * d, x2 + nx * d, y2 + ny * d); continue; } }
      const d = (sd >= 0 ? 1 : -1) * 7.5; s += line(x1, y1, x2, y2);
      const c1 = p.lab || tP ? 0 : 6, c2 = q.lab || tQ ? 0 : 6;
      s += line(x1 + nx * d + ux * c1, y1 + ny * d + uy * c1, x2 + nx * d - ux * c2, y2 + ny * d - uy * c2);
    }
  }
  const T = (x, y, t, sz = 22, an = 'middle') => `<text x="${n1(x)}" y="${n1(y)}" font-size="${sz}" text-anchor="${an}" font-family="'Nunito Sans',system-ui,sans-serif" font-weight="800" fill="${ink}">${t}</text>`;
  const dot = (x, y) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="2.5" fill="${ink}"/>`;
  for (const id in A) {
    const a = A[id];
    if (a.lab) {
      s += T(a.x, a.y + 8, a.el);
      if (a.h) {
        const w = a.el.length > 1 ? 14 : a.el === 'O' || a.el === 'N' ? 9.5 : 8.5, t = a.ph ? 'Ph' : 'H', tw = a.ph ? 25 : 15.5, sub = a.h > 1;
        if (a.side === 'l') { const x = a.x - w - (sub ? 9 : 0); s += T(x, a.y + 8, t, 22, 'end'); if (sub) s += T(x, a.y + 13, a.h, 14, 'start'); }
        else if (a.side === 'r') { s += T(a.x + w, a.y + 8, t, 22, 'start'); if (sub) s += T(a.x + w + tw, a.y + 13, a.h, 14, 'start'); }
        else { const y = a.y + (a.side === 'u' ? -11 : 27); s += T(a.x, y, t); if (sub) s += T(a.x + 8, y + 5, a.h, 14, 'start'); }
      }
    }
    const R = a.lab ? (a.el.length > 1 ? 18.5 : 16.5) : 12;
    a.lpp = a.lp.map((t) => { const cx = a.x + Math.cos(t) * R, cy = a.y + Math.sin(t) * R * (a.lab ? 0.98 : 1), px = -Math.sin(t) * 4.6, py = Math.cos(t) * 4.6; s += dot(cx + px, cy + py) + dot(cx - px, cy - py); return [cx, cy]; });
    if (a.rad !== undefined) { const cx = a.x + Math.cos(a.rad) * R, cy = a.y + Math.sin(a.rad) * R; s += `<circle cx="${n1(cx)}" cy="${n1(cy)}" r="3.4" fill="${ink}"/>`; a.radp = [cx, cy]; }
    if (a.q) { const r = a.lab ? 21 : 16; let cx = a.x + Math.cos(a.qa) * r, cy = a.y + Math.sin(a.qa) * r; a.qp = [cx, cy];
      s += `<circle cx="${n1(cx)}" cy="${n1(cy)}" r="6.6" fill="${bg}" stroke="${ink}" stroke-width="1.8"/><path d="M${n1(cx - 3.4)} ${n1(cy)}h6.8${a.q > 0 ? `M${n1(cx)} ${n1(cy - 3.4)}v6.8` : ''}" stroke="${ink}" stroke-width="1.8"/>`; }
  }
  return s;
}
function inRing(m, i, j) {
  const { A } = m; const prev = { [i]: null }, q = [i];
  while (q.length) { const c = q.shift(); for (const n of A[c].nbr) { if (c === i && n === j) continue; if (n in prev) continue; prev[n] = c; if (n === j) { let x = 0, y = 0, k = 0, p = j; while (p !== null) { x += A[p].x; y += A[p].y; k++; p = prev[p]; } return k <= 7 ? [x / k, y / k] : null; } q.push(n); } }
  return null;
}
/* arrow geometry */
const mid = (m, s) => [(m.A[s[0]].x + m.A[s[1]].x) / 2, (m.A[s[0]].y + m.A[s[1]].y) / 2];
function srcPt(m, s, to) {
  if (s.length === 2) return mid(m, s);
  const a = m.A[s[0]]; let pts = a.radp ? [a.radp] : a.lpp || []; if (!pts.length) return [a.x, a.y];
  return pts.reduce((b, p) => (Math.hypot(p[0] - to[0], p[1] - to[1]) < Math.hypot(b[0] - to[0], b[1] - to[1]) ? p : b));
}
function dstPt(m, ar) {
  if (ar.d.length === 2 && ar.e) return { p: mid(m, ar.d), r: 5 };
  if (ar.n === 1 && ar.d.length === 2) return { p: mid(m, ar.d), r: 2 };
  const a = m.A[ar.f]; return { p: [a.x, a.y], r: a.lab ? 20 : 9 };
}
function curve(m, P, Q, r, own, n) {
  const dx = Q[0] - P[0], dy = Q[1] - P[1], l = Math.hypot(dx, dy) || 1; let best = null;
  const pts = Object.values(m.A);
  const bends = own ? [Math.max(30, l * 0.9), Math.max(24, l * 0.6), Math.max(40, l * 1.3)] : [l * 0.28 + 8, l * 0.45 + 10, l * 0.65 + 12, l * 0.15 + 4];
  for (const bd of bends) for (const sg of [1, -1]) {
    const cx = P[0] + dx * (own ? 0.55 : 0.5) - dy / l * bd * sg, cy = P[1] + dy * (own ? 0.55 : 0.5) + dx / l * bd * sg;
    let ex = Q[0] - cx, ey = Q[1] - cy; const el = Math.hypot(ex, ey) || 1; ex /= el; ey /= el; const X = Q[0] - ex * r, Y = Q[1] - ey * r;
    let cost = Math.abs(bd - bends[0]) * 0.02;
    for (let i = 1; i < 12; i++) { const t = i / 12, u = 1 - t, x = u * u * P[0] + 2 * u * t * cx + t * t * X, y = u * u * P[1] + 2 * u * t * cy + t * t * Y;
      for (const a of pts) { const d = Math.hypot(a.x - x, a.y - y), need = a.lab ? 19 : 9; const near = Math.hypot(a.x - Q[0], a.y - Q[1]) < 2 || Math.hypot(a.x - P[0], a.y - P[1]) < 24; if (d < need && !near) cost += (need - d) / 6; } }
    if (!best || cost < best.cost) best = { cost, cx, cy, X, Y, ex, ey };
  }
  const { cx, cy, X, Y, ex, ey } = best, bx = X - ex * 11, by = Y - ey * 11;
  const head = n === 1 ? `${n1(X)},${n1(Y)} ${n1(bx - ex * 2 - ey * 9)},${n1(by - ey * 2 + ex * 9)} ${n1(bx)},${n1(by)}` : `${n1(X)},${n1(Y)} ${n1(bx - ey * 6)},${n1(by + ex * 6)} ${n1(bx + ey * 6)},${n1(by - ex * 6)}`;
  return { d: `M${n1(P[0])} ${n1(P[1])}Q${n1(cx)} ${n1(cy)} ${n1(bx)} ${n1(by)}`, h: head, mid: [0.25 * P[0] + 0.5 * cx + 0.25 * X, 0.25 * P[1] + 0.5 * cy + 0.25 * Y], P, c: [cx, cy], E: [X, Y], cost: best.cost };
}
function ownCurve(m, P, a, n) {
  let ux = a.x - P[0], uy = a.y - P[1]; const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l; const R = a.lab ? 21 : 10; let best = null;
  const hl = a.lab && a.h ? [a.x + (a.side === 'l' ? -24 : a.side === 'r' ? 22 : 0), a.y + (a.side === 'u' ? -19 : a.side === 'd' ? 19 : 0)] : null;
  for (const sg of [1, -1]) for (const th of [0.14, 0.6, 0.95]) {
    const nx = -uy * sg, ny = ux * sg, X = a.x + nx * R * Math.cos(th) - ux * R * Math.sin(th), Y = a.y + ny * R * Math.cos(th) - uy * R * Math.sin(th), k = R + 24 - th * 6, cx = P[0] + nx * k - ux * (2 + th * 8), cy = P[1] + ny * k - uy * (2 + th * 8);
    let cost = (th - 0.14) * 1.8; if (hl) for (const [x, y] of [[X, Y], [(cx + X) / 2, (cy + Y) / 2], [cx, cy]]) { const q = Math.hypot(hl[0] - x, hl[1] - y); if (q < 20) cost += (20 - q) / 2.6; }
    for (const o of Object.values(m.A)) { if (o === a) { continue; } for (const [x, y] of [[cx, cy], [X, Y], [(cx + X) / 2, (cy + Y) / 2]]) { const d = Math.hypot(o.x - x, o.y - y); if (d < 26) cost += (26 - d) / 6; } if (o.nbr) { } }
    for (const k in m.B) { const b = m.B[k], p = m.A[b.i], q = m.A[b.j]; for (let t = 0; t <= 1; t += 0.25) { const d = Math.hypot(p.x + (q.x - p.x) * t - (cx + X) / 2, p.y + (q.y - p.y) * t - (cy + Y) / 2); if (d < 13) cost += (13 - d) / 8; } }
    (a.lpp || []).forEach((p) => { const d = Math.hypot(p[0] - X, p[1] - Y); if (d < 9) cost += 0.35; }); if (a.qp && Math.hypot(a.qp[0] - X, a.qp[1] - Y) < 13) cost += 1.5;
    if (!best || cost < best.cost) best = { cost, cx, cy, X, Y };
  }
  const { cx, cy, X, Y } = best; let ex = X - cx, ey = Y - cy; const e = Math.hypot(ex, ey) || 1; ex /= e; ey /= e; const bx = X - ex * 10, by = Y - ey * 10;
  const h = n === 1 ? `${n1(X)},${n1(Y)} ${n1(bx - ex * 2 - ey * 9)},${n1(by - ey * 2 + ex * 9)} ${n1(bx)},${n1(by)}` : `${n1(X)},${n1(Y)} ${n1(bx - ey * 5.5)},${n1(by + ex * 5.5)} ${n1(bx + ey * 5.5)},${n1(by - ex * 5.5)}`;
  return { d: `M${n1(P[0])} ${n1(P[1])}Q${n1(cx)} ${n1(cy)} ${n1(bx)} ${n1(by)}`, h, mid: [0.25 * P[0] + 0.5 * cx + 0.25 * X, 0.25 * P[1] + 0.5 * cy + 0.25 * Y], P, c: [cx, cy], E: [X, Y] };
}
function geom(m, ar) {
  if (ar.s.length === 2 && ar.d.length === 1) return ownCurve(m, mid(m, ar.s), m.A[ar.d[0]], ar.n); const t = dstPt(m, ar), P = srcPt(m, ar.s, t.p), own = ar.s.length === 2 && ar.d.length === 1; return curve(m, P, t.p, t.r, own, ar.n); }
const arrowSvg = (g, col = RED, extra = '') => `<g ${extra}><path d="${g.d}" fill="none" stroke="${col}" stroke-width="4" stroke-linecap="round"/><polygon points="${g.h}" fill="${col}"/></g>`;
function live(P, x, y, n) { const dx = x - P[0], dy = y - P[1], l = Math.hypot(dx, dy); if (l < 8) return ''; return arrowSvg(curve({ A: {} }, P, [x, y], 0, false, n)); }
function picture(st, W, H, o = {}) { const m = analyse(st, o.ph), f = fit(st, W, H, o.pad || 26, o.max || 1); return `<svg viewBox="${n1(f.x)} ${n1(f.y)} ${n1(f.w)} ${n1(f.h)}" width="100%" height="${o.css || H}" aria-hidden="true">${molecule(m, o)}${o.arrows ? o.arrows.map((a) => arrowSvg(geom(m, a))).join('') : ''}</svg>`; }
root.Draw = { analyse, fit, box, molecule, geom, arrowSvg, live, picture, srcPt, dstPt, mid, key, RED, INK };
})(typeof window !== 'undefined' ? window : globalThis);
