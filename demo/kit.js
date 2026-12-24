// Small shared helpers: DOM, number formats and three SVG charts with tooltips and a table view.
export const $ = s => document.querySelector(s);
export const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const num = (v, d = 0) => Number(v).toLocaleString('en-GB', {minimumFractionDigits:d, maximumFractionDigits:d});
export const pct = (v, d = 0) => num(v * 100, d) + '%';
export const get = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f + ' ' + r.status); return f.endsWith('.bin') ? r.arrayBuffer() : r.json(); };

let tip;
export function showTip(e, html) {
  tip ??= document.body.appendChild(Object.assign(document.createElement('div'), {className:'tip'}));
  tip.hidden = false; tip.innerHTML = html;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.min(innerWidth - w - 8, e.clientX + 14 + w > innerWidth ? e.clientX - w - 14 : e.clientX + 14) + 'px';
  tip.style.top = Math.max(8, Math.min(innerHeight - h - 8, e.clientY - h - 10)) + 'px';
}
export const hideTip = () => { if (tip) tip.hidden = true; };

export function ticks(lo, hi, n = 5) {
  const raw = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(raw)), s = [1,2,2.5,5,10].find(k => k * p >= raw) * p, out = [];
  for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) out.push(+v.toFixed(10));
  return out;
}
const live = new Map();
const watch = new ResizeObserver(es => es.forEach(e => live.get(e.target)?.()));
function mount(host, draw, table) {
  if (!live.has(host)) { host.classList.add('plot'); watch.observe(host); }
  host._table = table;
  live.set(host, () => host._asTable ? showTable(host) : draw());
  live.get(host)();
}
function showTable(host) {
  const [head, rows] = host._table();
  host.innerHTML = `<div class="scroll" style="position:absolute;inset:0"><table><tr>${head.map((h,i) => `<th${i?' class="n"':''}>${esc(h)}</th>`).join('')}</tr>${
    rows.map(r => `<tr>${r.map((c,i) => `<td${i?' class="n"':''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-table]'); if (!b) return;
  const host = $(b.dataset.table); host._asTable = !host._asTable;
  b.textContent = host._asTable ? 'Show chart' : 'Show table'; live.get(host)?.();
});
function frame(host, o) {
  const W = host.clientWidth, H = host.clientHeight, L = o.left ?? 46, R = o.right ?? 14, T = 12, B = o.xTitle ? 40 : 26;
  const x = v => L + (v - o.x[0]) / (o.x[1] - o.x[0] || 1) * (W - L - R), y = v => H - B - (v - o.y[0]) / (o.y[1] - o.y[0] || 1) * (H - T - B);
  let s = ticks(...o.y, Math.max(2, Math.round(H / 60))).map(t => `<line class="grid" x1="${L}" x2="${W-R}" y1="${y(t)}" y2="${y(t)}"/><text x="${L-8}" y="${y(t)+4}" text-anchor="end">${o.yFmt?.(t) ?? num(t)}</text>`).join('');
  s += (o.xTicks ?? ticks(...o.x, Math.round(W / 110)).map(t => [t, o.xFmt?.(t) ?? num(t)])).filter(([t]) => t >= o.x[0] && t <= o.x[1]).map(([t, l]) => `<text x="${x(t)}" y="${H-B+18}" text-anchor="middle">${esc(l)}</text>`).join('');
  if (o.xTitle) s += `<text x="${(L+W-R)/2}" y="${H-3}" text-anchor="middle">${esc(o.xTitle)}</text>`;
  s += `<line class="axis" x1="${L}" x2="${W-R}" y1="${H-B}" y2="${H-B}"/>`;
  return {W, H, L, R, T, B, x, y, s};
}
/** o: {x:[lo,hi], y:[lo,hi], series:[{name,color,pts:[[x,y]],dash,band:[[x,lo,hi]]}], rules:[{x|y,label}], xName} */
export function line(host, o) {
  mount(host, () => {
    const f = frame(host, o); if (f.W < 10) return;
    const path = p => p.map((q, i) => (i && p[i-1][1] != null ? 'L' : 'M') + f.x(q[0]).toFixed(1) + ' ' + f.y(q[1]).toFixed(1)).join('');
    let s = f.s;
    for (const r of o.shade ?? []) s += `<rect x="${f.x(r[0])}" y="${f.T}" width="${Math.max(0, f.x(r[1])-f.x(r[0]))}" height="${f.H-f.T-f.B}" fill="#ffffff0c"/>`;
    for (const a of o.series) {
      if (a.band) s += `<path d="${path(a.band.map(b => [b[0], b[2]]))}${path(a.band.map(b => [b[0], b[1]]).reverse()).replace('M','L')}Z" fill="${a.color}" opacity=".16"/>`;
      s += `<path d="${path(a.pts)}" fill="none" stroke="${a.color}" stroke-width="${a.width ?? 2}" stroke-linejoin="round" ${a.dash ? 'stroke-dasharray="5 5"' : ''}/>`;
      if (a.dots) s += a.pts.map(p => `<circle cx="${f.x(p[0])}" cy="${f.y(p[1])}" r="4" fill="${p[2] ?? a.color}" stroke="var(--card)" stroke-width="1.5"/>`).join('');
    }
    for (const r of o.rules ?? []) s += r.y != null
      ? `<line x1="${f.L}" x2="${f.W-f.R}" y1="${f.y(r.y)}" y2="${f.y(r.y)}" stroke="var(--text-2)" stroke-dasharray="3 4"/><text x="${f.W-f.R}" y="${f.y(r.y)-6}" text-anchor="end" style="fill:var(--text-2)">${esc(r.label)}</text>`
      : `<line x1="${f.x(r.x)}" x2="${f.x(r.x)}" y1="${f.T}" y2="${f.H-f.B}" stroke="var(--text-2)"/><text x="${f.x(r.x)+(r.end?-7:7)}" y="${f.T+10}" text-anchor="${r.end?'end':'start'}" style="fill:var(--text-2)">${esc(r.label)}</text>`;
    host.innerHTML = `<svg role="img" aria-label="${esc(o.label ?? '')}">${s}<line class="cross" y1="${f.T}" y2="${f.H-f.B}" stroke="#ffffff55" visibility="hidden"/><rect width="${f.W}" height="${f.H}" fill="transparent"/></svg>`;
    const svg = host.firstChild, cross = svg.querySelector('.cross');
    svg.onpointermove = e => {
      const v = o.x[0] + (e.clientX - svg.getBoundingClientRect().left - f.L) / (f.W - f.L - f.R) * (o.x[1] - o.x[0]);
      const rows = o.series.map(a => [a, a.pts.reduce((m, p) => Math.abs(p[0]-v) < Math.abs(m[0]-v) ? p : m, a.pts[0])]).filter(r => r[1]);
      if (!rows.length) return;
      const at = rows.reduce((m, r) => Math.abs(r[1][0]-v) < Math.abs(m-v) ? r[1][0] : m, rows[0][1][0]);
      cross.setAttribute('visibility','visible'); cross.setAttribute('x1', f.x(at)); cross.setAttribute('x2', f.x(at));
      showTip(e, `<b>${esc((o.tipX ?? o.xFmt ?? num)(at))}</b>` + rows.filter(r => r[1][0] === at).map(([a, p]) => `<span class="sw" style="background:${a.color}"></span>${esc(a.name)}: ${esc((o.tipY ?? o.yFmt ?? num)(p[1]))}<br>`).join(''));
    };
    svg.onpointerleave = () => { hideTip(); cross.setAttribute('visibility','hidden'); };
    if (o.onX) { svg.style.cursor = 'pointer'; svg.onclick = e => o.onX(o.x[0] + (e.clientX - svg.getBoundingClientRect().left - f.L) / (f.W - f.L - f.R) * (o.x[1] - o.x[0])); }
  }, () => {
    const xs = [...new Set(o.series.flatMap(a => a.pts.map(p => p[0])))].sort((a, b) => a - b), maps = o.series.map(a => new Map(a.pts));
    return [[o.xName ?? o.xTitle ?? '', ...o.series.map(a => a.name)], xs.map(v => [(o.tipX ?? o.xFmt ?? num)(v), ...maps.map(m => m.has(v) ? (o.tipY ?? o.yFmt ?? num)(m.get(v)) : '')])];
  });
}
/** o: {x,y,pts:[{x,y,r,color,tip,on}], line:[[x,y],[x,y]], onPick} */
export function scatter(host, o) {
  mount(host, () => {
    const f = frame(host, o); if (f.W < 10) return;
    host.innerHTML = `<svg role="img" aria-label="${esc(o.label ?? '')}">${f.s}${o.pts.map((p, i) =>
      `<circle data-i="${i}" cx="${f.x(p.x)}" cy="${f.y(p.y)}" r="${p.r ?? 5}" fill="${p.color}" fill-opacity="${p.on === false ? .13 : .8}" stroke="${p.pick ? '#fff' : 'var(--card)'}" stroke-width="${p.pick ? 2.5 : 1.2}"/>`).join('')}${
      o.line ? `<line x1="${f.x(o.line[0][0])}" y1="${f.y(o.line[0][1])}" x2="${f.x(o.line[1][0])}" y2="${f.y(o.line[1][1])}" stroke="var(--text)" stroke-width="2" stroke-dasharray="6 5"/>` : ''}<rect width="${f.W}" height="${f.H}" fill="transparent"/></svg>`;
    const svg = host.firstChild;
    const near = e => { const b = svg.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top; let m = null, d = 24;
      o.pts.forEach((p, i) => { const k = Math.hypot(f.x(p.x)-mx, f.y(p.y)-my); if (p.on !== false && k < d) { d = k; m = i; } }); return m; };
    svg.onpointermove = e => { const i = near(e); svg.style.cursor = i != null && o.onPick ? 'pointer' : ''; i == null ? hideTip() : showTip(e, o.pts[i].tip); };
    svg.onpointerleave = hideTip;
    if (o.onPick) svg.onclick = e => { const i = near(e); if (i != null) o.onPick(o.pts[i], i); };
  }, () => [o.cols, o.pts.filter(p => p.on !== false).map(p => p.row)]);
}
/** o: {y:[lo,hi], bars:[{label,v,color,tip}], sel, onPick} */
export function columns(host, o) {
  mount(host, () => {
    const n = o.bars.length, f = frame(host, {...o, x:[-.5, n - .5], xTicks:o.bars.map((b, i) => [i, b.label]).filter((_, i) => i % Math.ceil(n * 34 / Math.max(1, host.clientWidth)) === 0)});
    if (f.W < 10) return;
    const w = Math.min(46, (f.W - f.L - f.R) / n - 2), z = f.y(Math.max(0, o.y[0]));
    host.innerHTML = `<svg role="img" aria-label="${esc(o.label ?? '')}">${f.s}${o.bars.map((b, i) => { const y = f.y(b.v), h = Math.max(1, Math.abs(z - y));
      return `<g data-i="${i}" opacity="${o.sel == null || o.sel === i ? 1 : .35}"><rect x="${f.x(i)-w/2}" y="${Math.min(y, z)}" width="${w}" height="${h}" rx="${Math.min(4, h/2, w/2)}" fill="${b.color ?? 'var(--s1)'}"/><rect x="${f.x(i-.5)}" y="${f.T}" width="${f.x(1)-f.x(0)}" height="${f.H-f.T-f.B}" fill="transparent"/></g>`; }).join('')}</svg>`;
    host.firstChild.onpointermove = e => { const g = e.target.closest('g'); g ? showTip(e, o.bars[g.dataset.i].tip) : hideTip(); };
    host.firstChild.onpointerleave = hideTip;
    if (o.onPick) host.firstChild.onclick = e => { const g = e.target.closest('g'); if (g) o.onPick(+g.dataset.i); };
  }, () => [[o.xTitle ?? '', o.name ?? 'Value'], o.bars.map(b => [b.label, (o.yFmt ?? num)(b.v)])]);
}
/** rows: [{label, v, text, color, id}] */
export function bars(host, rows, {max, sel, onPick, label = 130} = {}) {
  const top = max ?? Math.max(...rows.map(r => Math.abs(r.v)), 1e-9), t = onPick ? 'button' : 'div';
  host.className = 'bars'; host.style.setProperty('--lab', label + 'px');
  host.innerHTML = rows.map(r => `<${t} class="bar" data-id="${esc(r.id ?? r.label)}" ${onPick ? `aria-pressed="${sel === (r.id ?? r.label)}"` : ''}><span title="${esc(r.label)}">${esc(r.label)}</span><em style="width:${Math.abs(r.v)/top*100}%;${r.color ? `--c:${r.color}` : ''}"></em><output>${esc(r.text)}</output></${t}>`).join('');
  host.onclick = onPick ? e => { const b = e.target.closest('.bar'); if (b) onPick(b.dataset.id); } : null;
}
export const stats = (host, list) => { host.className = 'stats'; host.innerHTML = list.map(([v, l]) => `<div><strong>${esc(v)}</strong><span>${esc(l)}</span></div>`).join(''); };
export const group = (host, items, cur, pick) => { host.className = 'btns'; host.innerHTML = items.map(([v, l]) => `<button type="button" class="btn${v === cur ? ' on' : ''}" aria-pressed="${v === cur}" data-v="${esc(v)}">${esc(l)}</button>`).join('');
  host.onclick = e => { const b = e.target.closest('button'); if (b) pick(b.dataset.v); }; };
export const range = (id, fn, fmt = num) => { const i = $(id), o = i.parentElement.querySelector('output'); const go = () => { o.value = fmt(+i.value); fn(+i.value); }; i.oninput = go; o.value = fmt(+i.value); return i; };
