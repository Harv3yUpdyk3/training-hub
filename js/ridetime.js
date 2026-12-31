// Best time to ride: scores each daylight hour of the forecast and picks the best window.
// Same scoring as the Best Time to Ride app on Will's Tronbyt display; change both together.
(() => {
  const KEY = 'hub.hourly';
  const FRESH = 30 * 6e4, KEEP = 6 * 36e5; // refetch after 30 min; a saved forecast is usable for 6 hours
  const COLD_F = 35; // hours that feel colder than this are marked down hard
  const THUNDER = [95, 96, 99], SNOW = [71, 73, 75, 77, 85, 86], FREEZING = [56, 57, 66, 67];
  // lowest score, word, tone
  const RATINGS = [[80, 'Great', 'great'], [62, 'Good', 'good'], [42, 'OK', 'ok'], [25, 'Tough', 'tough'], [-Infinity, 'Skip it', 'skip']];
  const SKIP = 25;
  const rating = (s) => { const r = RATINGS.find(([low]) => s >= low); return { word: r[1], tone: r[2] }; };
  const sum = (xs) => xs.reduce((a, b) => a + b, 0);

  // ---- The forecast, hour by hour (Open-Meteo, free, no key) ----
  const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
  let inflight = null;
  const forecast = () => {
    const s = saved();
    if (s && Date.now() - s.at < FRESH) return Promise.resolve(s);
    const home = window.HUB_CONFIG.home;
    return (inflight = inflight || fetch('https://api.open-meteo.com/v1/forecast?latitude=' + home.lat + '&longitude=' + home.lng
      + '&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m'
      + '&daily=sunrise,sunset&timezone=America%2FNew_York&temperature_unit=fahrenheit&wind_speed_unit=mph&past_days=1&forecast_days=3')
      .then((r) => { if (!r.ok) throw new Error('Weather service said ' + r.status); return r.json(); })
      .then((j) => { const n = { at: Date.now(), hourly: j.hourly, daily: j.daily, timezone: j.timezone }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch {} return n; })
      .catch((e) => { if (s && Date.now() - s.at < KEEP) return s; throw e; })
      .finally(() => { inflight = null; }));
  };

  // ---- Scoring ----
  const hourAt = (hr, i) => {
    // Rain, chance and gusts are reported for the hour before the timestamp.
    const feel = hr.apparent_temperature[i], temp = hr.temperature_2m[i], wind = hr.wind_speed_10m[i];
    if (feel == null || temp == null || wind == null) return null;
    const gust = hr.wind_gusts_10m[i + 1] || wind;
    const chance = hr.precipitation_probability[i + 1] || 0, rain = hr.precipitation[i + 1] || 0;
    const codes = [hr.weather_code[i] || 0, hr.weather_code[i + 1] || 0];
    const any = (list) => codes.some((c) => list.includes(c));
    const lost = { cold: 0, hot: 0, windy: 0, rain: 0, storms: 0, snow: 0, icy: 0, 'wet roads': 0 };
    if (feel < 60) lost.cold = (60 - feel) * 0.9;
    if (feel < COLD_F) lost.cold += 25;
    if (feel > 78) lost.hot = (feel - 78) * 2 + (feel >= 103 ? 30 : 0);
    lost.windy = Math.max(0, wind - 8) * 2 + Math.max(0, gust - 22) * 1.2;
    lost.rain = Math.max(0, chance - 10) * 0.45 + Math.min(30, rain * 15);
    if (any(THUNDER)) lost.storms = 70;
    if (any(SNOW)) { lost.snow = 40 + lost.rain; lost.rain = 0; }
    const before = hr.precipitation.slice(Math.max(0, i - 11), i + 1).map((x) => x || 0);
    if (any(FREEZING) || (temp <= 32 && sum(before) > 0.5)) lost.icy = 45;
    else if (sum(before.slice(-2)) > 0.3) lost['wet roads'] = 8;
    return { score: Math.max(0, 100 - sum(Object.values(lost))), lost, feel, temp, wind, gust, dir: hr.wind_direction_10m[i] || 0, chance, snow: lost.snow > 0 };
  };

  const windowAt = (hours, start, end) => {
    const parts = [];
    for (let h = Math.floor(start / 60); h < Math.ceil(end / 60); h++) {
      if (!hours.has(h)) return null;
      parts.push([hours.get(h), (Math.min(end, h * 60 + 60) - Math.max(start, h * 60)) / 60]);
    }
    const size = sum(parts.map((p) => p[1]));
    const mean = (f) => sum(parts.map(([x, w]) => f(x) * w)) / size;
    // A window is only as good as its worst hour, so that counts too.
    const score = 0.6 * mean((x) => x.score) + 0.4 * Math.min(...parts.map(([x]) => x.score));
    let why = '', most = 9;
    for (const k of Object.keys(parts[0][0].lost)) { const v = mean((x) => x.lost[k]); if (v > most) { why = k; most = v; } }
    // Average wind direction as a vector, so 350 and 10 make north.
    const rad = Math.PI / 180;
    const east = mean((x) => x.wind * Math.sin(x.dir * rad)), north = mean((x) => x.wind * Math.cos(x.dir * rad));
    return {
      start, end, score, why, temp: mean((x) => x.temp), feel: mean((x) => x.feel), wind: mean((x) => x.wind),
      gust: Math.max(...parts.map(([x]) => x.gust)), chance: Math.max(...parts.map(([x]) => x.chance)),
      dir: (Math.atan2(east, north) / rad + 360) % 360, snow: parts.some(([x]) => x.snow),
    };
  };

  const clock = (t) => { const [h, m] = t.split('T')[1].split(':'); return +h * 60 + +m; };
  // The best window of `length` hours on one date. minute = now, or -1 for a day that hasn't started.
  const planDay = (fc, date, length, minute) => {
    const n = fc.daily.time.indexOf(date);
    if (n < 0 || !fc.daily.sunrise[n] || !fc.daily.sunset[n]) return null;
    const sunrise = clock(fc.daily.sunrise[n]), sunset = clock(fc.daily.sunset[n]);
    const hours = new Map();
    fc.hourly.time.forEach((t, i) => {
      if (t.slice(0, 10) !== date || i + 1 >= fc.hourly.time.length) return;
      const x = hourAt(fc.hourly, i);
      if (x) hours.set(+t.slice(11, 13), x);
    });
    // Whole-hour starts still ahead, plus leaving right now.
    const starts = Array.from({ length: 24 }, (_, h) => h * 60).filter((s) => s > minute);
    if (minute >= 0) starts.unshift(minute);
    let best = null, rank = -Infinity;
    for (const s of starts) {
      const e = s + length * 60;
      if (s < sunrise || e > sunset) continue;
      const w = windowAt(hours, s, e);
      if (!w) continue;
      w.now = s === minute;
      const r = w.score + (w.now ? 3 : 0); // near ties go to leaving now
      if (r > rank) { rank = r; best = w; }
    }
    return { date, sunrise, sunset, hours, best };
  };

  // Today and tomorrow at home (Atlanta), whatever time zone the phone is in.
  const plan = (fc, length, at = new Date()) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: fc.timezone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(at).map((x) => [x.type, x.value]));
    const date = `${p.year}-${p.month}-${p.day}`, minute = +p.hour * 60 + +p.minute;
    const next = fc.daily.time.find((d) => d > date);
    return { minute, today: planDay(fc, date, length, minute), tomorrow: next ? planDay(fc, next, length, -1) : null };
  };

  const LEN = 'hub.ride-hours';
  const getLength = () => { let v = 0; try { v = Number(localStorage.getItem(LEN)); } catch {} return [1, 2, 3, 4].includes(v) ? v : 2; };
  const setLength = (v) => { try { localStorage.setItem(LEN, String(v)); } catch {} };

  window.rideTime = { forecast, plan, rating, SKIP, getLength, setLength };
})();
