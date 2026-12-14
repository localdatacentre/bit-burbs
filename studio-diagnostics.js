// Bit-Burbs diagnostics. No account data, URLs, messages, stacks or raw user agent leave the page.
(() => {
  'use strict';
  const origin = 'https://localdatacentre.github.io';
  const root = '/bit-burbs/';
  if (location.origin !== origin || ![root, root+'index.html'].includes(location.pathname)
      || window.top !== window || navigator.doNotTrack === '1' || window.doNotTrack === '1'
      || navigator.globalPrivacyControl || window.BBDiagnostics) return;
  const endpoint = 'https://bb-backend.jaredcraig-collins.workers.dev/api/studio-telemetry';
  const preference = 'bit-burbs:diagnostics';
  let enabled;
  try { enabled = localStorage.getItem(preference) !== 'off'; } catch { return; }
  const ua = navigator.userAgent || '';
  const device = /iPhone|iPod/i.test(ua) ? 'iphone'
    : /iPad/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ipad'
    : /Android/i.test(ua) ? 'android' : /Macintosh|Windows|Linux|CrOS/.test(ua) ? 'desktop' : 'other';
  const display = navigator.standalone || window.matchMedia?.('(display-mode: standalone)').matches
    ? 'standalone' : 'browser';
  function post(payload) {
    if (!enabled || navigator.onLine === false) return;
    // Never block play, follow a redirect, share cookies or retry an unavailable endpoint.
    try {
      fetch(endpoint, {
        method:'POST', credentials:'omit', referrerPolicy:'no-referrer', redirect:'error',
        keepalive:true, headers:{'Content-Type':'text/plain;charset=UTF-8'},
        body:JSON.stringify({v:1, build:'20261215-11', device, display, ...payload})
      }).catch(()=>{});
    } catch {}
  }
  const files = new Set([
    'index.html','studio-diagnostics.js','road-roundabout.js','road-art.js','road-signals.js',
    'studio-presence.js','owner-gift.js','player-account.js','city-sprites.js','dosh-shop-schedule.js',
    'exchange-room.js','residential-cats.js','city-reward-core.js','economy-core.js','grid-display.js',
    'legacy-water-repair.js','daily-task-core.js','daily-task-session.js'
  ]);
  const names = new Set(['Error','TypeError','RangeError','ReferenceError','SyntaxError','DOMException','URIError']);
  const position = n => Number.isInteger(n) && n > 0 && n <= 999999 ? n : 0;
  const seen = new Set();
  let nextDay = 0;
  function report(error, kind = 'error', event) {
    if (!enabled || navigator.onLine === false) return;
    try {
      const now = Date.now();
      if (now >= nextDay) { seen.clear(); nextDay = now + 86400000; }
      if (seen.size >= 5) return;
      const rawName = error?.name;
      const name = names.has(rawName) ? rawName : 'Other';
      let file = 'unknown', line = 0, column = 0;
      let src = event?.filename, row = event?.lineno, col = event?.colno;
      if (!src && typeof error?.stack === 'string') {
        // Safari and Chromium both use a trailing :line:column for game frames.
        const frame = error.stack.slice(0,4096).match(/(https:\/\/localdatacentre\.github\.io\/bit-burbs\/[^\s)]*?):(\d+):(\d+)\)?(?:\n|$)/);
        if (frame) { src = frame[1]; row = Number(frame[2]); col = Number(frame[3]); }
      }
      if (src) {
        const url = new URL(src);
        if (url.origin !== origin || !url.pathname.startsWith(root)) return;
        const basename = url.pathname.slice(root.length) || 'index.html';
        if (files.has(basename)) {
          file = basename;
          line = position(row);
          column = position(col);
        }
      }
      const key = [kind,name,file,line,column].join('/');
      if (seen.has(key)) return;
      seen.add(key);
      post({type:'error',kind,name,file,line,column});
    } catch {} // Reporters must never mask the original failure.
  }
  window.addEventListener('error', e => report(e.error,'error',e));
  window.addEventListener('unhandledrejection', e => report(e.reason,'rejection'));

  // Reuse the game's one-second FPS samples. No extra timers or animation frames.
  let count = 0, sum = 0, mode = 0, next = 0, loadSent = false;
  function sample(fps, cap) {
    if (!enabled || document.hidden || navigator.onLine === false || fps <= 0 || fps > 360) return;
    try {
      const now = performance.now();
      if (now < next) return;
      if (mode !== cap) { count = sum = 0; mode = cap; }
      sum += fps;
      if (++count < 10) return;
      const average = Math.round(sum/count);
      count = sum = 0;
      next = now + 300000;
      const nav = !loadSent && performance.getEntriesByType?.('navigation')[0];
      const loadMs = Math.min(120000,Math.round(nav?.loadEventEnd || nav?.domComplete || 0));
      post({type:'perf',fps:average,cap,loadMs});
      if (loadMs > 0) loadSent = true;
    } catch {}
  }
  function updateSetting(on) {
    enabled = on;
    count = sum = 0;
    const input = document.getElementById('menuDiagnostics');
    if (input) input.checked = enabled;
  }
  function setEnabled(on) {
    try { localStorage.setItem(preference,on ? 'on' : 'off'); }
    catch { on = false; }
    updateSetting(on);
  }
  window.addEventListener('storage', e => {
    if (e.key === preference) updateSetting(e.newValue === 'on');
  });
  window.BBDiagnostics = Object.freeze({
    get enabled() { return enabled; }, setEnabled, sample, report: error => report(error)
  });
  function bindMenu() {
    const input = document.getElementById('menuDiagnostics');
    if (!input) return;
    input.parentElement.hidden = false;
    input.checked = enabled;
    input.onchange = () => setEnabled(input.checked);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',bindMenu,{once:true});
  else bindMenu();
})();
