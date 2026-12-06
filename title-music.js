// Banksia Morning — the Bit-Burbs title theme.
(() => {
  'use strict';

  const sampleRate = 22050;
  const beat = 60 / 110;
  // Each measure contains a bass note, a plucked chord and a lead phrase.
  // Lead lengths are eighth notes. A zero pitch leaves breathing room.
  const bars = [
    [50, [62, 66, 69, 71], [[0, 1], [74, 1], [78, 2], [81, 1], [83, 1], [81, 2]]],
    [47, [62, 66, 69, 71], [[78, 3], [74, 1], [73, 1], [74, 2], [0, 1]]],
    [43, [62, 66, 67, 71], [[71, 1], [74, 1], [78, 2], [79, 2], [78, 1], [74, 1]]],
    [45, [61, 64, 67, 69], [[76, 3], [0, 1], [73, 2], [71, 1], [69, 1]]],

    [42, [61, 64, 66, 69], [[0, 1], [73, 1], [76, 1], [78, 1], [81, 3], [0, 1]]],
    [47, [62, 66, 69, 71], [[83, 2], [81, 1], [78, 2], [74, 1], [78, 2]]],
    [52, [62, 64, 67, 71], [[79, 3], [78, 1], [76, 2], [74, 1], [71, 1]]],
    [45, [61, 64, 67, 69], [[73, 2], [76, 2], [0, 1], [69, 1], [73, 1], [76, 1]]],

    [50, [62, 66, 69, 71], [[74, 2], [78, 1], [81, 2], [83, 1], [86, 2]]],
    [43, [62, 66, 67, 71], [[83, 3], [81, 1], [79, 1], [78, 1], [74, 2]]],
    [52, [62, 64, 67, 71], [[76, 1], [79, 1], [83, 2], [81, 1], [79, 1], [76, 2]]],
    [45, [61, 64, 67, 69], [[73, 2], [76, 1], [73, 1], [69, 2], [0, 2]]]
  ];

  function voice(harmonics) {
    const table = new Float32Array(1024);
    for (let i = 0; i < table.length; i++) {
      const phase = i * Math.PI * 2 / table.length;
      for (let h = 0; h < harmonics.length; h++) {
        table[i] += harmonics[h] * Math.sin((h + 1) * phase);
      }
    }
    return table;
  }

  function renderTheme(context) {
    const buffer = context.createBuffer(1, Math.round(bars.length * 4 * beat * sampleRate), sampleRate);
    const samples = buffer.getChannelData(0);
    const pulse = voice([.82, .16, .25, -.08, .07]);
    const pluck = voice([.79, .17, .13, .05]);
    const bass = voice([.84, .06, -.09]);
    const bell = voice([.77, 0, .06, .2]);

    function note(table, pitch, time, duration, amplitude, short) {
      const start = Math.round(time * sampleRate);
      const count = Math.min(Math.round(duration * sampleRate), samples.length - start);
      const step = table.length * 440 * Math.pow(2, (pitch - 69) / 12) / sampleRate;
      const attack = sampleRate * .008;
      const release = Math.min(count / 2, sampleRate * .054);
      const decay = Math.exp(-(short ? 3.1 : .6) / count);
      let phase = 0;
      for (let i = 0; i < count; i++) {
        const edge = Math.min(1, i / attack, (count - i - 1) / release);
        samples[start + i] += table[Math.floor(phase) % table.length] * amplitude * edge;
        phase += step;
        amplitude *= decay;
      }
    }

    bars.forEach(([root, chord, phrase], bar) => {
      const start = bar * 4 * beat;
      let eighth = 0;
      for (const [pitch, length] of phrase) {
        // Nudge the upbeats for a lilting walk through the city.
        const when = start + eighth * beat / 2 + (eighth % 2 ? .024 : 0);
        if (pitch) note(pulse, pitch, when, length * beat * .45, .124, false);
        eighth += length;
      }
      note(bass, root, start, beat * 1.3, .115, false);
      note(bass, root + 7, start + beat * 2, beat * .76, .085, false);
      for (const offset of [.56, 2.56]) {
        chord.forEach((pitch, i) => note(pluck, pitch, start + beat * offset + i * .014,
          beat * .74, .027, true));
      }
      // High, quiet replies at the ends of phrases.
      if (bar % 4 === 3) {
        note(bell, chord[1] + 12, start + beat * 3, beat * .43, .048, true);
        note(bell, chord[0] + 12, start + beat * 3.55, beat * .39, .04, true);
      }
      for (const offset of [1, 3]) note(pluck, 83, start + offset * beat, .047, .017, true);
    });
    return buffer;
  }

  let session = null;
  let generation = 0;
  let offset = 0;
  let releaseTimer = 0;

  function notify() {
    window.dispatchEvent(new Event('bbtitlemusicchange'));
  }

  function stop() {
    ++generation;
    clearTimeout(releaseTimer);
    if (!session) return;
    const current = session;
    const {context, source, gain} = current;
    if (source) {
      const time = context.currentTime;
      offset = (offset + Math.max(0, time - current.startedAt)) % current.buffer.duration;
      gain.gain.cancelScheduledValues(time);
      gain.gain.setTargetAtTime(0, time, .006);
      source.stop(time + .032);
      current.source = null;
      notify();
    }
    // A quick toggle can reuse the context. Release the score and device when idle.
    releaseTimer = setTimeout(() => {
      if (session !== current || current.source) return;
      session = null;
      if (context.state !== 'closed') context.close().catch(() => {});
    }, 45);
  }

  async function start() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    const request = generation;
    try {
      clearTimeout(releaseTimer);
      if (!session || session.context.state === 'closed') {
        const context = new Audio();
        session = {context, source: null, buffer: null};
        context.addEventListener('statechange', notify);
      }
      const current = session;
      const context = current.context;
      // Resume inside the caller's gesture, before any score generation.
      if (context.state !== 'running') await context.resume();
      if (generation !== request || session !== current || context.state !== 'running') return false;
      if (current.source) return true;
      current.buffer ||= renderTheme(context);
      const gain = context.createGain();
      const source = context.createBufferSource();
      source.buffer = current.buffer;
      source.loop = true;
      source.connect(gain);
      gain.connect(context.destination);
      source.onended = () => {source.disconnect(); gain.disconnect();};
      const now = context.currentTime;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(.72, now + .025);
      source.start(now, offset);
      Object.assign(current, {gain, source, startedAt: now});
      notify();
      return true;
    } catch {
      if (generation === request) stop();
      return false;
    }
  }

  window.BBTitleMusic = {
    start, stop,
    get playing() { return !!session?.source && session.context.state === 'running'; }
  };
})();
