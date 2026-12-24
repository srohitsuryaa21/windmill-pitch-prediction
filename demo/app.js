import {$, get, num, line, stats, range} from './kit.js';
import {createModels} from './model.js';

const [data, bin] = await Promise.all([get('data.json'), get('trees.bin')]);
const m = createModels(data, bin);
const N = data.series.wind_speed.length - data.warmup, t0 = Date.parse(data.start.replace(' ', 'T') + 'Z') + data.warmup * 6e5;
const time = i => new Date(t0 + i * 6e5).toLocaleString('en-GB', {weekday:'short', hour:'2-digit', minute:'2-digit', timeZone:'UTC'});
const NAMES = [['optimal','Right angle','#ece8df'],['linear','Linear model','var(--s3)'],['adaptive','XGBoost + correction','var(--s1)']];
let gust = 0, len = 6, at = 150, now = 150, out, timer;
$('#key').innerHTML = NAMES.map(([, n, c]) => `<span><i class="sw" style="background:${c}"></i>${n}</span>`).join('');

function run() {
  out = m.run({gust, at, steps:len * 6});
  $('#miss').textContent = `linear ${num(mean('linear'), 2)}°, XGBoost ${num(mean('adaptive'), 3)}°`;
  draw();
}
const mean = k => out[k].reduce((s, v, i) => s + Math.abs(v - out.optimal[i]), 0) / N;
function draw() {
  const pts = k => Array.from(out[k], (v, i) => [i, v]);
  const lo = Math.min(-3, ...out.linear), hi = Math.max(1, ...out.optimal, ...out.linear, ...out.adaptive);
  const X = {x:[0, N - 1], xTicks:Array.from({length:N / 72}, (_, i) => [i * 72, time(i * 72)]), tipX:time, shade:gust ? [[at, at + len * 6]] : [], xName:'Time',
    onX:v => { at = now = Math.round(Math.max(0, Math.min(N - 7, v))); gust || $('#gust').value !== '0' ? run() : ($('#gust').value = 4, $('#gust').oninput()); step(); }};
  line($('#angle'), {...X, y:[lo, hi * 1.05], yFmt:v => num(v, 1) + '°', tipY:v => num(v, 2) + '°', label:'Blade angle over three days', rules:[{x:now, label:'', end:now > N * .8}],
    series:NAMES.map(([k, name, color]) => ({name, color, pts:pts(k), width:k === 'optimal' ? 4 : 1.8}))});
  line($('#wind'), {...X, y:[0, Math.max(14, ...out.wind) + 1], yFmt:v => num(v), tipY:v => num(v, 1) + ' m/s', label:'Wind speed', rules:[{x:now, label:''}],
    series:[{name:'Wind, m/s', color:'var(--s2)', pts:pts('wind')}]});
}
function step() {
  $('#when').textContent = time(now);
  stats($('#now'), [[num(out.wind[now], 1) + ' m/s', 'wind'], ...NAMES.map(([k, n]) => [num(out[k][now], 2) + '°', n])]);
  $('#warn').textContent = out.wind[now] > data.maxWind ? `Above ${num(data.maxWind, 1)} m/s, stronger than anything in training` : '';
}
let turn = 0, last = 0;
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
$('#b').innerHTML = [0, 120, 240].map(a => `<g transform="rotate(${a} 100 64)">${$('#b').innerHTML.replace('id="blade"', 'class="blade"')}</g>`).join('');
function spin(t) {
  turn += Math.min(50, t - last) * out.rpm[now] * .006 * .35; last = t;
  $('#hub').setAttribute('transform', `rotate(${turn % 360} 100 64)`);
  // Feathering: a steeper blade shows less of its face.
  document.querySelectorAll('.blade').forEach(b => b.setAttribute('transform', `translate(100 0) scale(${Math.cos((out.adaptive[now] + 3) * 4 * Math.PI / 180).toFixed(3)} 1) translate(-100 0)`));
  if (!still) requestAnimationFrame(spin);
}
$('#play').onclick = () => {
  if (timer) { clearInterval(timer); timer = null; $('#play').textContent = 'Play'; return; }
  $('#play').textContent = 'Pause';
  timer = setInterval(() => { now = (now + 1) % N; step(); draw(); }, 120);
};
$('#clear').onclick = () => { $('#gust').value = 0; $('#gust').oninput(); };
range('#gust', v => { gust = v; if (v) now = Math.min(N - 1, at + 3); run(); step(); }, v => (v > 0 ? '+' : '') + num(v, 1) + ' m/s');
range('#len', v => { len = v; run(); step(); }, v => v + (v === 1 ? ' hour' : ' hours'));
run(); step(); requestAnimationFrame(spin);
