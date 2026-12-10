'use strict';
// Bit-Burbs weather: the real weather where the player is, drawn as pixel
// rain, storms, clouds, fog and snow over the city, with umbrellas for walkers.
// Live data comes from Open-Meteo (free, no key). Every failure is quiet: the
// city keeps its last known weather, or clear skies.
(function () {
  const MODE_SETTING = 'bit-burbs:weather-mode';
  const CACHE_SETTING = 'bit-burbs:weather-v1';
  const REFRESH_MS = 15 * 60 * 1000;
  const MODES = { live: 'Live', clear: 'Sunny', rain: 'Rain', storm: 'Storm' };

  // Rough city coordinates for when the player hasn't shared their location.
  const ZONES = {
    'Australia/Brisbane': [-27.47, 153.03], 'Australia/Sydney': [-33.87, 151.21], 'Australia/Melbourne': [-37.81, 144.96],
    'Australia/Adelaide': [-34.93, 138.6], 'Australia/Perth': [-31.95, 115.86], 'Australia/Darwin': [-12.46, 130.84],
    'Australia/Hobart': [-42.88, 147.33], 'Australia/Canberra': [-35.28, 149.13], 'Australia/Lindeman': [-20.27, 148.72],
    'Pacific/Auckland': [-36.85, 174.76], 'Europe/London': [51.51, -0.13], 'Europe/Paris': [48.86, 2.35], 'Europe/Berlin': [52.52, 13.4],
    'America/New_York': [40.71, -74.01], 'America/Chicago': [41.88, -87.63], 'America/Denver': [39.74, -104.99],
    'America/Los_Angeles': [34.05, -118.24], 'America/Toronto': [43.65, -79.38], 'America/Vancouver': [49.28, -123.12],
    'Asia/Singapore': [1.35, 103.82], 'Asia/Tokyo': [35.68, 139.69], 'Asia/Manila': [14.6, 120.98], 'Asia/Kolkata': [28.61, 77.21]
  };

  const LABELS = {
    0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog',
    51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
    61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
    71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
    80: 'Light showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Snow showers',
    95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm'
  };

  // WMO weather code to what the city shows.
  function wmo(code, precipitation) {
    code = Number(code);
    let kind = 'clear', intensity = 0;
    if (code === 2) { kind = 'cloudy'; intensity = .35; }
    else if (code === 3) { kind = 'cloudy'; intensity = .9; }
    else if (code === 45 || code === 48) { kind = 'fog'; intensity = .8; }
    else if (code >= 51 && code <= 57) { kind = 'drizzle'; intensity = code >= 55 ? .9 : code >= 53 ? .6 : .3; }
    else if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
      kind = 'rain'; intensity = code === 65 || code === 82 ? 1 : code === 63 || code === 81 || code === 67 ? .65 : .35;
    }
    else if ((code >= 71 && code <= 77) || code === 85 || code === 86) { kind = 'snow'; intensity = code === 75 || code === 86 ? 1 : code === 73 ? .65 : .35; }
    else if (code >= 95) { kind = 'storm'; intensity = 1; }
    // A wet reading under a dry code still gets a sprinkle.
    if ((kind === 'clear' || kind === 'cloudy') && Number(precipitation) >= .3) { kind = 'drizzle'; intensity = .45; }
    return { kind, intensity };
  }

  // Smoothed amounts, 0 to 1, eased towards the weather's targets.
  const amt = { rain: 0, cloud: .1, gloom: 0, dim: 0, fog: 0, snow: 0, storm: 0, slant: .25 };
  function targets(kind, intensity) {
    const t = { rain: 0, cloud: .12, gloom: 0, dim: 0, fog: 0, snow: 0, storm: 0 };
    if (kind === 'cloudy') Object.assign(t, { cloud: .35 + .55 * intensity, gloom: .15 * intensity, dim: .06 + .12 * intensity });
    else if (kind === 'fog') Object.assign(t, { fog: .75, cloud: .45, gloom: .15, dim: .16 });
    else if (kind === 'drizzle') Object.assign(t, { rain: .22 + .22 * intensity, cloud: .8, gloom: .45, dim: .24 });
    else if (kind === 'rain') Object.assign(t, { rain: .45 + .55 * intensity, cloud: .95, gloom: .7, dim: .3 + .1 * intensity });
    else if (kind === 'storm') Object.assign(t, { rain: 1, cloud: 1, gloom: 1, dim: .5, storm: 1 });
    else if (kind === 'snow') Object.assign(t, { snow: .4 + .6 * intensity, cloud: .9, gloom: .35, dim: .18 });
    return t;
  }

  let mode = 'live';
  try { const saved = localStorage.getItem(MODE_SETTING); if (MODES[saved]) mode = saved; } catch (e) { /* storage blocked */ }
  let live = null;
  try { const v = JSON.parse(localStorage.getItem(CACHE_SETTING) || 'null'); if (v && v.data && isFinite(v.at)) live = v; } catch (e) { /* ignore */ }
  let getLoc = () => null, fetching = false, timer = null;

  function current() {
    if (mode === 'clear') return { kind: 'clear', intensity: 0, label: 'Sunny', preview: true };
    if (mode === 'rain') return { kind: 'rain', intensity: .7, label: 'Rain', preview: true };
    if (mode === 'storm') return { kind: 'storm', intensity: 1, label: 'Thunderstorm', preview: true };
    if (!live) return { kind: 'clear', intensity: 0, label: '', preview: false };
    const d = live.data, w = wmo(d.weather_code, d.precipitation);
    return Object.assign(w, { label: LABELS[d.weather_code] || '', temp: d.temperature_2m, unit: live.unit || '°C',
      wind: d.wind_speed_10m, windDir: d.wind_direction_10m, preview: false });
  }

  function place() {
    const loc = getLoc();
    if (loc && loc.src === 'gps' && isFinite(loc.lat) && isFinite(loc.lon)) return { lat: loc.lat, lon: loc.lon };
    let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* ignore */ }
    if (ZONES[tz]) return { lat: ZONES[tz][0], lon: ZONES[tz][1] };
    if (loc && isFinite(loc.lat) && isFinite(loc.lon)) return { lat: loc.lat, lon: loc.lon };
    return null;
  }
  function fahrenheit() {
    try { return /-US\b|^en-US$/.test(Intl.DateTimeFormat().resolvedOptions().locale || navigator.language || ''); } catch (e) { return false; }
  }

  async function refresh(force) {
    if (fetching || typeof fetch !== 'function') return;
    const at = place(); if (!at) return;
    const near = live && Math.abs(live.lat - at.lat) < .25 && Math.abs(live.lon - at.lon) < .25;
    if (!force && near && Date.now() - live.at < REFRESH_MS) return;
    fetching = true;
    const f = fahrenheit();
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + at.lat.toFixed(2) + '&longitude=' + at.lon.toFixed(2) +
      '&current=temperature_2m,weather_code,cloud_cover,precipitation,wind_speed_10m,wind_direction_10m,is_day' +
      (f ? '&temperature_unit=fahrenheit' : '');
    let abort = null;
    try {
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      if (ctl) abort = setTimeout(() => ctl.abort(), 10000);
      const res = await fetch(url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined });
      if (!res.ok) return;
      const json = await res.json();
      const d = json && json.current;
      if (!d || !isFinite(d.weather_code)) return;
      live = { at: Date.now(), lat: at.lat, lon: at.lon, unit: f ? '°F' : '°C', data: d };
      try { localStorage.setItem(CACHE_SETTING, JSON.stringify(live)); } catch (e) { /* ignore */ }
      api.onChange && api.onChange();
    } catch (e) { /* offline or blocked: keep the last weather */ }
    finally { if (abort) clearTimeout(abort); fetching = false; }
  }

  function start(locFn) {
    if (typeof locFn === 'function') getLoc = locFn;
    refresh(false);
    if (timer === null) timer = setInterval(() => { if (!document.hidden) refresh(false); }, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(false); });
  }

  function setMode(next) {
    if (!MODES[next]) return;
    mode = next;
    try { localStorage.setItem(MODE_SETTING, next); } catch (e) { /* ignore */ }
    if (next === 'live') refresh(false);
    api.onChange && api.onChange();
  }

  function summary() {
    const w = current();
    if (!w.label) return '';
    return w.label + (isFinite(w.temp) ? ' · ' + Math.round(w.temp) + '°' : '');
  }
  function iconKind(day) {
    const w = current();
    if (w.kind === 'storm') return 'stormy';
    if (w.kind === 'rain' || w.kind === 'drizzle') return 'rainy';
    if (w.kind === 'snow') return 'snowy';
    if (w.kind === 'fog') return 'foggy';
    if (w.kind === 'cloudy' && w.intensity > .5) return 'cloud';
    return day ? 'sun' : 'moon';
  }

  /* ---------- simulation ---------- */
  let flashAt = -99, nextFlash = 0, boltSeed = 1, thunderAt = 0, lights = false, rainbowFrom = -1, wasWet = false;
  let clock = 0;
  function rnd(a, b, c) { let x = (a * 374761393 + b * 668265263 + (c || 0) * 2147483647) | 0; x = (x ^ (x >>> 13)) * 1274126177; return ((x ^ (x >>> 16)) >>> 0) / 4294967295; }

  // The umbrella frame for an open amount and direction: 0 closed, 1 half,
  // 2 popped wide (opening only), 3 open; -1 when put away.
  function brollyFrame(open, dir) {
    if (open <= 0) return -1;
    if (dir > 0) return open < .3 ? 0 : open < .55 ? 1 : open < .8 ? 2 : 3;
    return open > .65 ? 3 : open > .35 ? 1 : 0;
  }

  function tick(dt, walkers) {
    if (!(dt > 0)) return;
    clock += dt;
    const w = current(), t = targets(w.kind, w.intensity);
    const k = Math.min(1, dt / 2.5);
    for (const key in t) amt[key] += (t[key] - amt[key]) * k;
    let slant = w.kind === 'storm' ? .8 : .3;
    if (isFinite(w.wind)) slant = Math.min(1, .15 + w.wind / 40) * (Math.sin((w.windDir || 0) * Math.PI / 180) > 0 ? -1 : 1);
    amt.slant += (slant - amt.slant) * k;
    // Lights stay on through a storm, with some slack so they never flicker.
    if (!lights && amt.storm > .55) lights = true; else if (lights && amt.storm < .35) lights = false;
    // A rainbow after the rain clears.
    const wet = amt.rain > .2;
    if (wasWet && !wet && w.kind !== 'storm') rainbowFrom = clock;
    wasWet = wet;
    if (rainbowFrom >= 0 && clock - rainbowFrom > 100) rainbowFrom = -1;
    // Lightning, every 5 to 16 seconds in a storm, thunder a beat later.
    if (amt.storm > .6 && clock >= nextFlash) {
      if (nextFlash > 0) { flashAt = clock; boltSeed = Math.floor(Math.random() * 1e6); thunderAt = clock + .35 + Math.random() * .9; nextFlash = clock + 5 + Math.random() * 11; }
      else nextFlash = clock + 1.5 + Math.random() * 3;
    }
    if (thunderAt && clock >= thunderAt) { thunderAt = 0; try { api.onThunder && api.onThunder(); } catch (e) { /* no audio */ } }
    // Umbrellas pop open a moment after the rain starts, one by one.
    if (!walkers) return;
    for (const p of walkers) {
      if (p.brollyColour === undefined) {
        p.brollyColour = Math.floor(Math.random() * BROLLIES.length);
        p.brollyWet = wet;
        // Out of a door into the rain: open it on the doorstep. Already
        // walking when they appear: it's already up.
        p.brolly = wet && !p.fromDoor ? 1 : 0;
        p.brollyWait = wet ? .35 + Math.random() * .8 : 0;
        p.brollyDir = 1;
      }
      if (p.brollyWet !== wet) { p.brollyWet = wet; p.brollyWait = wet ? .2 + Math.random() * 2.6 : .5 + Math.random() * 3; }
      if (p.brollyWait > 0) { p.brollyWait -= dt; continue; }
      if (wet && p.brolly < 1) { p.brollyDir = 1; p.brolly = Math.min(1, p.brolly + dt / .45); }
      else if (!wet && p.brolly > 0) { p.brollyDir = -1; p.brolly = Math.max(0, p.brolly - dt / .4); }
    }
  }
  function stormLights() { return lights; }
  function walkPace() { return 1 + .2 * amt.rain; }

  /* ---------- umbrellas ---------- */
  const BROLLIES = [
    ['#E5484D'], ['#F5B83D'], ['#38B6A8'], ['#F07AB0'], ['#4F86E8'], ['#9A68EE'], ['#FF8B3D'], ['#7CCB52'], ['#2F3D63'], ['#F1EBDD'],
    ['#E5484D', '#F5B83D', '#4F86E8'], ['#F07AB0', '#FFF4F8', '#F07AB0'], ['#38B6A8', '#F6FBF7', '#38B6A8'], ['#2F3D63', '#F5B83D', '#2F3D63']
  ];
  // 13 columns: walker columns -2 to 10. 14 rows: walker rows -7 to 6.
  const SHAFT = '.......K.....';
  const FRAMES = [
    ['.............', '.............', '.......K.....', '.......A.....', '......aA.....', '......aA.....', '......aA.....', '.......a.....', SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT],
    ['.............', '......K......', '.....AAA.....', '....AAAAA....', '....aaaaa....', '....a..Ka....', SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT],
    ['.............', '......K......', '...AAAAAAA...', 'AAAAaAAAaAAAA', 'aaaaaaaaaaaaa', 'a...a..Ka...a', SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT],
    ['......K......', '....AAAAA....', '..AAaAAAaAA..', '.AAAaAAAaAAA.', '.aaaaaaaaaaa.', '.a..a..Ka..a.', SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT]
  ];
  function shadeHex(hex, f) {
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, t = [27, 22, 38];
    return '#' + [r, g, b].map((v, i) => Math.round(v + (t[i] - v) * f).toString(16).padStart(2, '0')).join('');
  }
  const brollyCache = new Map();
  function brollySprite(colour, frame, flip, q, tint) {
    const key = colour + '|' + frame + '|' + flip + '|' + q;
    let s = brollyCache.get(key);
    if (s) return s;
    const panels = BROLLIES[colour % BROLLIES.length];
    const c = document.createElement('canvas'); c.width = 13; c.height = 14;
    const g = c.getContext('2d');
    FRAMES[frame].forEach((row, y) => {
      for (let x = 0; x < 13; x++) {
        const ch = row[flip ? 12 - x : x];
        if (ch === '.') continue;
        const col = flip ? 12 - x : x;
        const base = panels[panels.length === 1 ? 0 : col <= 4 ? 0 : col <= 7 ? 1 : 2];
        const hex = ch === 'K' ? '#3B3340' : ch === 'a' ? shadeHex(base, .32) : base;
        g.fillStyle = tint ? tint(hex) : hex; g.fillRect(x, y, 1, 1);
      }
    });
    if (brollyCache.size > 600) brollyCache.clear();
    brollyCache.set(key, c);
    return c;
  }
  // Drawn under the walker, whose sprite starts at device pixel (x, y).
  function drawUmbrella(c, p, x, y, px, flip, q, tint) {
    const frame = brollyFrame(p.brolly || 0, p.brollyDir || 1);
    if (frame < 0) return;
    const ox = flip ? -4 : -2;
    c.drawImage(brollySprite(p.brollyColour || 0, frame, flip, q, tint), x + ox * px, y - 7 * px, 13 * px, 14 * px);
    // Drips off the canopy edges in heavier rain.
    if (frame === 3 && amt.rain > .3) {
      const seed = (p.brollyColour || 0) * 7 + (p.skin || 0);
      c.fillStyle = 'rgba(205,225,255,.85)';
      for (const edge of [1, 11]) {
        const run = (clock * 4 + seed * .37 + edge * .21) % 3;
        if (run > 2) continue;
        const col = flip ? 12 - edge : edge;
        c.fillRect(x + (ox + col) * px, y + (-1 + Math.floor(run * 2)) * px, px, px);
      }
    }
  }

  /* ---------- clouds ---------- */
  let cloudArt = null;
  function makeClouds() {
    const arts = [];
    for (let n = 0; n < 6; n++) {
      const cw = 30 + Math.floor(rnd(n, 1) * 16), ch = 13 + Math.floor(rnd(n, 2) * 4);
      const blobs = [], count = 4 + Math.floor(rnd(n, 3) * 3);
      for (let b = 0; b < count; b++) {
        const r = 3.5 + rnd(n, b, 4) * 3.5;
        blobs.push({ x: r + (cw - 2 * r) * (b / (count - 1)), y: ch - 2 - r * (.55 + .45 * rnd(n, b, 5)), r });
      }
      const mask = (x, y) => x >= 0 && y >= 0 && x < cw && y < ch - 1 && blobs.some(b => (x + .5 - b.x) ** 2 + (y + .5 - b.y) ** 2 <= b.r * b.r);
      const paint = (tones) => {
        const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const g = cv.getContext('2d');
        for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
          if (!mask(x, y)) continue;
          const tone = !mask(x, y - 1) || !mask(x, y - 2) ? 0 : !mask(x, y + 1) || !mask(x, y + 2) ? 2 : 1;
          g.fillStyle = tones[tone]; g.fillRect(x, y, 1, 1);
        }
        return cv;
      };
      arts.push({ w: cw, h: ch, white: paint(['#FFFFFF', '#EEF2F7', '#C9D3DF']), grey: paint(['#9EA8B7', '#838D9D', '#666F7F']), shadow: paint(['#1D2A33', '#1D2A33', '#1D2A33']) });
    }
    return arts;
  }
  const PERIOD_X = 1300, PERIOD_Y = 800, SLOTS = 14;
  function drawClouds(c, v, t) {
    const count = Math.round(amt.cloud * SLOTS);
    if (!count) return;
    cloudArt = cloudArt || makeClouds();
    const z = v.z, cell = Math.max(v.PX, Math.round(4 * z / v.PX) * v.PX);
    const lift = 150 * z, vx0 = -v.cx / z, vx1 = (v.W - v.cx) / z, vy0 = -v.cy / z, vy1 = (v.H - v.cy) / z;
    const gloom = Math.min(1, Math.max(amt.gloom, v.dark * .75));
    const speed = 7 + 9 * Math.abs(amt.slant);
    // Zoomed right in, you're under the clouds: they thin out.
    const near = Math.max(.2, Math.min(1, 2.1 - z));
    for (let pass = 0; pass < 2; pass++) for (let k = 0; k < count; k++) {
      const art = cloudArt[k % cloudArt.length];
      const w = art.w * cell, h = art.h * cell;
      const bx = rnd(k, 21) * PERIOD_X + t * speed * (.8 + .4 * rnd(k, 22)) * (amt.slant < 0 ? -1 : 1);
      const by = rnd(k, 23) * PERIOD_Y;
      const ww = w / z, hh = (h + lift) / z;
      const nx0 = Math.ceil((vx0 - ww - bx) / PERIOD_X), nx1 = Math.floor((vx1 + ww - bx) / PERIOD_X);
      const ny0 = Math.ceil((vy0 - h / z - by) / PERIOD_Y), ny1 = Math.floor((vy1 + hh - by) / PERIOD_Y);
      for (let nx = nx0; nx <= nx1; nx++) for (let ny = ny0; ny <= ny1; ny++) {
        const sx = Math.round((v.cx + (bx + nx * PERIOD_X) * z) / v.PX) * v.PX;
        const sy = Math.round((v.cy + (by + ny * PERIOD_Y) * z) / v.PX) * v.PX;
        if (pass === 0) {
          // Shadows on the ground first, under every cloud.
          c.globalAlpha = (.1 + .06 * gloom) * near;
          c.drawImage(art.shadow, sx + Math.round(lift * .25 / v.PX) * v.PX, sy, w, h);
        } else {
          const y = sy - Math.round(lift / v.PX) * v.PX;
          const a = (.58 + .25 * gloom) * near;
          if (gloom < .98) { c.globalAlpha = a * (1 - gloom); c.drawImage(art.white, sx, y, w, h); }
          if (gloom > .02) { c.globalAlpha = a * gloom; c.drawImage(art.grey, sx, y, w, h); }
        }
      }
    }
    c.globalAlpha = 1;
  }

  /* ---------- rain, snow, fog, lightning ---------- */
  function drawRain(c, v, t) {
    const u = v.PX, W = v.W, H = v.H;
    const max = Math.max(160, Math.min(800, W * H / 520));
    const n = Math.round(amt.rain * max);
    if (!n) return;
    const slant = amt.slant, step = Math.abs(slant) > .35 ? Math.sign(slant) * u : 0;
    const spanX = W + 240, spanY = H + 80;
    for (let layer = 0; layer < 2; layer++) {
      const near = layer === 1, count = near ? Math.round(n * .55) : n - Math.round(n * .55);
      c.beginPath();
      for (let k = 0; k < count; k++) {
        const id = k * 2 + layer, speed = (near ? 560 : 380) * (.85 + .3 * rnd(id, 31));
        const y = (rnd(id, 32) * spanY + t * speed) % spanY - 40;
        const xr = rnd(id, 33) * spanX + slant * (y * .45 + t * speed * .45);
        const x = ((xr % spanX) + spanX) % spanX - 120;
        const px = Math.round(x / u) * u, py = Math.round(y / u) * u, len = near ? 3 : 2;
        c.rect(px, py, u, len * u);
        c.rect(px + step, py + len * u, u, (len + 1) * u);
      }
      c.fillStyle = near ? (v.dark > .5 ? 'rgba(190,210,245,.8)' : 'rgba(225,238,255,.85)') : (v.dark > .5 ? 'rgba(160,180,220,.5)' : 'rgba(205,220,245,.55)');
      c.fill();
    }
    // Little splashes where drops land.
    const splashes = Math.round(n * .3);
    c.beginPath();
    for (let k = 0; k < splashes; k++) {
      const period = .45 + rnd(k, 41) * .35, off = rnd(k, 42) * period;
      const cycle = Math.floor((t + off) / period), local = (t + off) - cycle * period;
      if (local > .24) continue;
      const x = Math.round(rnd(k, cycle, 43) * W / u) * u, y = Math.round((hudPad(v) + rnd(k, cycle, 44) * (H - hudPad(v))) / u) * u;
      const f = Math.floor(local / .08);
      if (f === 0) c.rect(x, y, u, u);
      else if (f === 1) { c.rect(x - u, y - u, u, u); c.rect(x + u, y - u, u, u); }
      else { c.rect(x - 2 * u, y, u, u); c.rect(x + 2 * u, y, u, u); c.rect(x - u, y - 2 * u, u, u); c.rect(x + u, y - 2 * u, u, u); }
    }
    c.fillStyle = v.dark > .5 ? 'rgba(190,210,245,.75)' : 'rgba(235,244,255,.85)';
    c.fill();
  }
  function hudPad(v) { return Math.min(v.H * .3, v.top || 0); }
  function drawSnow(c, v, t) {
    const u = v.PX, n = Math.round(amt.snow * Math.max(70, Math.min(260, v.W * v.H / 1800)));
    if (!n) return;
    c.beginPath();
    const spanX = v.W + 40, spanY = v.H + 40;
    for (let k = 0; k < n; k++) {
      const near = k % 3 === 0, speed = (near ? 60 : 38) * (.8 + .4 * rnd(k, 51));
      const y = (rnd(k, 52) * spanY + t * speed) % spanY - 20;
      const x = ((rnd(k, 53) * spanX + Math.sin(t * 1.3 + k) * 7 + amt.slant * t * 12) % spanX + spanX) % spanX - 20;
      const s = near ? 2 * u : u;
      c.rect(Math.round(x / u) * u, Math.round(y / u) * u, s, s);
    }
    c.fillStyle = 'rgba(255,255,255,.88)'; c.fill();
  }
  function drawFog(c, v, t) {
    if (amt.fog < .02) return;
    c.fillStyle = 'rgba(214,222,230,' + (.3 * amt.fog).toFixed(3) + ')';
    c.fillRect(0, 0, v.W, v.H);
    const u = v.PX;
    for (let k = 0; k < 6; k++) {
      const w = v.W * (.5 + .4 * rnd(k, 61)), h = (6 + Math.floor(rnd(k, 62) * 6)) * u;
      const x = ((rnd(k, 63) * (v.W + w) + t * (6 + 5 * rnd(k, 64))) % (v.W + w)) - w;
      const y = rnd(k, 65) * v.H;
      c.fillStyle = 'rgba(235,240,245,' + (.12 * amt.fog).toFixed(3) + ')';
      c.fillRect(Math.round(x / u) * u, Math.round(y / u) * u, Math.round(w / u) * u, h);
    }
  }
  function drawRainbow(c, v) {
    if (rainbowFrom < 0 || v.dark > .3) return;
    const age = clock - rainbowFrom;
    const a = Math.min(1, age / 4, (100 - age) / 15) * .3 * (1 - v.dark / .3) * (1 - amt.rain);
    if (a <= .01) return;
    const u = v.PX, cx = v.W * .55, cy = v.H * 1.05, r0 = Math.max(v.W, v.H) * .62, band = 2 * u;
    const cols = ['#FF5A5F', '#FF9F43', '#FFE066', '#6BD76B', '#4F9DF0', '#9A68EE'];
    c.globalAlpha = a;
    cols.forEach((col, b) => {
      const r = r0 - b * band;
      c.beginPath();
      for (let x = Math.max(0, Math.floor((cx - r) / u) * u); x <= Math.min(v.W, cx + r); x += u) {
        const dx = x + u / 2 - cx, y = cy - Math.sqrt(Math.max(0, r * r - dx * dx));
        c.rect(x, Math.round(y / u) * u, u, band);
      }
      c.fillStyle = col; c.fill();
    });
    c.globalAlpha = 1;
  }
  function drawLightning(c, v) {
    const age = clock - flashAt;
    if (age < 0 || age > .65) return;
    const flash = age < .06 ? .55 : age < .12 ? .1 : age < .2 ? .42 : Math.max(0, .42 * (1 - (age - .2) / .45));
    if (flash > 0) { c.fillStyle = 'rgba(232,238,255,' + (flash * .8).toFixed(3) + ')'; c.fillRect(0, 0, v.W, v.H); }
    if (age > .28) return;
    // A jagged pixel bolt with one fork.
    const u = v.PX, pts = [];
    let x = v.W * (.15 + .7 * rnd(boltSeed, 1)), y = -u * 4;
    const end = v.H * (.35 + .35 * rnd(boltSeed, 2));
    for (let s = 0; y < end; s++) { pts.push([x, y]); y += (10 + rnd(boltSeed, s, 3) * 14) * u; x += (rnd(boltSeed, s, 4) - .5) * 18 * u; }
    pts.push([x, y]);
    const fork = [], fromIdx = Math.max(1, Math.floor(pts.length * .45));
    let fx = pts[fromIdx][0], fy = pts[fromIdx][1];
    fork.push([fx, fy]);
    for (let s = 0; s < 3; s++) { fy += (8 + rnd(boltSeed, s, 5) * 10) * u; fx += (rnd(boltSeed, s, 6) > .5 ? 1 : -1) * (6 + rnd(boltSeed, s, 7) * 8) * u; fork.push([fx, fy]); }
    const line = (list, w) => {
      for (let i = 1; i < list.length; i++) {
        const [ax, ay] = list[i - 1], [bx, by] = list[i];
        const steps = Math.max(1, Math.round((by - ay) / u));
        for (let s = 0; s <= steps; s++) {
          const px = Math.round((ax + (bx - ax) * s / steps) / u) * u, py = Math.round((ay + (by - ay) * s / steps) / u) * u;
          c.rect(px - (w - 1) / 2 * u, py, w * u, u);
        }
      }
    };
    const fade = age < .12 || (age > .16 && age < .28) ? 1 : .35;
    c.globalAlpha = fade;
    c.beginPath(); line(pts, 3); line(fork, 3); c.fillStyle = 'rgba(160,190,255,.55)'; c.fill();
    c.beginPath(); line(pts, 1); line(fork, 1); c.fillStyle = '#FFFDF0'; c.fill();
    c.globalAlpha = 1;
  }

  // View: W, H (CSS pixels), PX (one art pixel), z, cx, cy (camera), dark, top.
  function draw(c, v) {
    const t = performance.now() / 1000;
    c.save();
    c.imageSmoothingEnabled = false;
    drawClouds(c, v, t);
    const dim = amt.dim * (1 - v.dark * .55);
    if (dim > .005) { c.fillStyle = 'rgba(52,64,88,' + dim.toFixed(3) + ')'; c.fillRect(0, 0, v.W, v.H); }
    drawFog(c, v, t);
    drawRainbow(c, v);
    drawRain(c, v, t);
    drawSnow(c, v, t);
    drawLightning(c, v);
    c.restore();
  }

  const api = {
    MODES, start, refresh, setMode, tick, draw, drawUmbrella, summary, iconKind, stormLights, walkPace,
    wmo, brollyFrame, targets, labels: LABELS, amounts: amt,
    get mode() { return mode; }, get live() { return live; }, current,
    onThunder: null, onChange: null
  };
  window.BBWeather = api;
})();
