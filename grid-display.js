// Utility demand and supply are saved in tenths of a displayed unit.
(function (root) {
  'use strict';

  function units(raw) {
    if (!Number.isSafeInteger(raw)) return '—';
    const digits = Math.abs(raw).toString().padStart(2, '0');
    const fraction = digits.endsWith('0') ? '' : digits.slice(-1);
    return (raw < 0 ? '-' : '') + digits.slice(0, -1) + (fraction ? '.' + fraction : '');
  }

  function rawUnits(displayed) {
    if (displayed == null) return null;
    if (typeof displayed !== 'string' && typeof displayed !== 'number') return NaN;
    const text = String(displayed).trim();
    if (!text) return null;
    if (!/^(?:\d+(?:\.\d?)?|\.\d)$/.test(text)) return NaN;
    const [whole, fraction] = text.split('.');
    const raw = Number((whole || '0') + (fraction || '0'));
    return Number.isSafeInteger(raw) ? raw : NaN;
  }

  function load(demand, supply) {
    if (!Number.isSafeInteger(demand) || demand < 0 || !Number.isSafeInteger(supply) || supply < 0) {
      return {percent: '—', status: 'Unavailable', state: 'unknown'};
    }
    if (supply === 0) {
      return demand === 0
        ? {percent: '—', status: 'No demand', state: 'idle'}
        : {percent: '—', status: 'No supply', state: 'no-supply'};
    }
    if (demand === supply) return {percent: '100%', status: 'At capacity', state: 'full'};

    // Round demand / supply exactly before converting the result into display text.
    const divisor = BigInt(supply);
    const rounded = (200n * BigInt(demand) + divisor) / (2n * divisor);
    const shortage = demand > supply;
    let percent = rounded + '%';
    if (rounded === 0n && demand > 0) percent = '<1%';
    if (rounded === 100n) percent = shortage ? '>100%' : '<100%';
    return shortage
      ? {percent, status: 'Shortage', state: 'shortage'}
      : {percent, status: 'Spare capacity', state: 'spare'};
  }

  const api = Object.freeze({units, rawUnits, load});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GridDisplay = api;
})(globalThis);
