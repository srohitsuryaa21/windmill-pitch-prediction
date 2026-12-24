// The notebook's features and its three trained models, in plain JavaScript.
const clip = (v, a, b) => Math.min(b, Math.max(a, v));
const optimal = w => w < 4 ? 0 : w < 11 ? -2.5 * (w - 4) / 7 : clip(18 * (w - 11) / 14, 0, 18);
const power = w => 0.5 * 1.225 * Math.PI * 256 * w ** 3 * 0.4 / 1000;

function forest(buf, {base, starts, nodes, offset}) {
  const cond = new Float32Array(buf, offset, nodes), left = new Int16Array(buf, offset + nodes * 4, nodes);
  const right = new Int16Array(buf, offset + nodes * 6, nodes), feat = new Uint8Array(buf, offset + nodes * 8, nodes);
  return x => {
    let sum = base;
    for (const s of starts) {
      let i = 0;
      while (left[s + i] >= 0) i = x[feat[s + i]] < cond[s + i] ? left[s + i] : right[s + i];
      sum += cond[s + i];
    }
    return sum;
  };
}

export function createModels(data, buf) {
  const xgb = forest(buf, data.xgb), corrector = forest(buf, data.corrector), S = data.series, W = data.warmup, L = data.linear;
  const start = Date.parse(data.start.replace(' ', 'T') + 'Z');
  const total = S.wind_speed.length;

  /** Add `gust` m/s to the wind from step `at` for `steps` readings, then predict every step. */
  function run({gust = 0, at = 0, steps = 0} = {}) {
    const wind = S.wind_speed.slice(), rpm = S.rotor_rpm.slice(), pitch = S.pitch_angle.slice(), opt = S.optimal_pitch.slice(), kw = S.power_output_kw.slice();
    if (gust) for (let i = W + at; i < Math.min(total, W + at + steps); i++) {
      const old = wind[i], w = clip(old + gust, 1.5, 25);
      wind[i] = w; opt[i] = optimal(w);
      rpm[i] = clip(rpm[i] + 3.5 * (w - old), 20, 45);
      pitch[i] = clip(pitch[i] + opt[i] - S.optimal_pitch[i], -3, 20);
      kw[i] = clip(kw[i] + power(w) - power(old), 0, 250);
    }
    const mean = (a, i) => { let s = 0; for (let k = i - 5; k <= i; k++) s += a[k]; return s / 6; };
    const out = {wind:wind.slice(W), rpm:rpm.slice(W), optimal:opt.slice(W), linear:[], xgb:[], adaptive:[]};
    for (let i = W; i < total; i++) {
      const d = new Date(start + i * 6e5), hour = d.getUTCHours();
      const doy = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
      const wm = mean(wind, i); let ss = 0; for (let k = i - 5; k <= i; k++) ss += (wind[k] - wm) ** 2;
      const f = {
        wind_speed:wind[i], temperature:S.temperature[i], rotor_rpm:rpm[i], pitch_angle:pitch[i],
        wind_speed_roll_mean:wm, wind_speed_roll_std:Math.sqrt(ss / 5), pitch_angle_roll_mean:mean(pitch, i), power_roll_mean:mean(kw, i),
        wind_speed_diff:wind[i] - wind[i-1], pitch_angle_diff:pitch[i] - pitch[i-1],
        hour_sin:Math.sin(2 * Math.PI * hour / 24), hour_cos:Math.cos(2 * Math.PI * hour / 24),
        doy_sin:Math.sin(2 * Math.PI * doy / 365), doy_cos:Math.cos(2 * Math.PI * doy / 365),
        wind_x_rpm:wind[i] * rpm[i], wind_squared:wind[i] ** 2, wind_cubed:wind[i] ** 3};
      for (const k of [1, 2, 3]) { f['wind_speed_lag' + k] = wind[i-k]; f['pitch_angle_lag' + k] = pitch[i-k]; f['rotor_rpm_lag' + k] = rpm[i-k]; }
      const x = data.features.map(n => f[n]), x32 = Float32Array.from(x), p = xgb(x32);
      out.linear.push(x.reduce((s, v, j) => s + (v - L.mean[j]) / L.scale[j] * L.coef[j], L.intercept));
      out.xgb.push(p); out.adaptive.push(p + corrector(x32));
    }
    return out;
  }
  return {run};
}
