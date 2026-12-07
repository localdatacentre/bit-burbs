// Only the signed-in game publishes presence. An owner visit requests transient city frames.
window.BBStudioPresence = (() => {
  'use strict';
  const idleDelay = 5000;
  const frameDelay = 2000;
  const maxImageLength = 48640;

  function start({send, active, scene, capture}) {
    const tab = crypto.randomUUID().replaceAll('-', '');
    let seq = 0, timer, inflight, watching = false, stopped = false, reported = false;
    let delayAfterError = idleDelay;
    function cancel() {
      clearTimeout(timer);
      inflight?.abort();
      inflight = null;
    }
    function offline() {
      cancel();
      watching = false;
      if (!reported) return;
      reported = false;
      // One small keepalive on hide. The server also expires interrupted tabs.
      void send({action:'presence', tab, seq:++seq, visible:false, scene:scene()}).catch(() => {});
    }
    async function pulse() {
      if (stopped || document.hidden || !active()) return;
      const request = new AbortController();
      inflight = request;
      const timeout = setTimeout(() => request.abort(), 5000);
      let delay = idleDelay;
      try {
        const mode = scene();
        const message = {action:'presence', tab, seq:++seq, visible:true, scene:mode};
        if (mode === 'city' && watching && capture) {
          const frame = await capture();
          if (frame && mode === scene()) message.frame = frame;
          else message.scene = scene();
        }
        if (request.signal.aborted || document.hidden || !active()) return;
        reported = true;
        const reply = await send(message, request.signal);
        if (request.signal.aborted || inflight !== request) return;
        const previouslyWatching = watching;
        watching = reply?.watching === true;
        delay = watching && mode === 'city' ? (previouslyWatching ? frameDelay : 0) : idleDelay;
        delayAfterError = idleDelay;
      } catch {
        watching = false;
        delay = delayAfterError;
        delayAfterError = Math.min(10000, delayAfterError * 2);
      } finally {
        clearTimeout(timeout);
        if (inflight === request) {
          inflight = null;
          if (!stopped && !document.hidden && active()) timer = setTimeout(pulse, delay);
        }
      }
    }
    function refresh() {
      if (stopped) return;
      if (document.hidden || !active()) { offline(); return; }
      cancel();
      void pulse();
    }
    function stop() {
      stopped = true;
      offline();
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('pagehide', offline);
      window.removeEventListener('online', refresh);
    }
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('pagehide', offline);
    window.addEventListener('online', refresh);
    refresh();
    return {stop, refresh};
  }

  // The caller supplies the game's world-only offscreen raster, before any text HUD.
  // Never capture the screen, the document, or any UI layered over the city.
  let preview, fitted = 0;
  const limits = [768, 448, 256];
  async function worldImage(world) {
    if (!world.width || !world.height) return undefined;
    try {
      preview ||= document.createElement('canvas');
      // Start at the last size that fitted. Each attempt is a full JPEG encode
      // on the player's device, every two seconds while the owner is watching.
      for (let n = fitted; n < limits.length; n++) {
        const limit = limits[n];
        const ratio = Math.min(1, limit / Math.max(world.width, world.height));
        preview.width = Math.max(1, Math.round(world.width * ratio));
        preview.height = Math.max(1, Math.round(world.height * ratio));
        const ctx = preview.getContext('2d');
        ctx.drawImage(world, 0, 0, preview.width, preview.height);
        const blob = await new Promise(resolve => preview.toBlob(resolve, 'image/jpeg', .68));
        if (!blob || blob.type !== 'image/jpeg') return undefined;
        if (23 + Math.ceil(blob.size / 3) * 4 > maxImageLength) continue;
        // Retry the larger size now and then, in case the view got simpler.
        fitted = n > 0 && Math.random() < .1 ? n - 1 : n;
        return await new Promise(resolve => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => resolve(undefined);
          reader.readAsDataURL(blob);
        });
      }
    } catch { /* Movement and presence still work when an image is unavailable. */ }
  }
  return {start, worldImage};
})();
