(function (root) {
  const B = typeof module !== 'undefined' && module.exports ? require('./board2048.js') : root.Board2048;
  const MAX_UNDOS = 3;

  const freshRecord = () => ({ best: 0, bestTile: 0, plays: 0 });
  const fresh = () => ({ records: { 4: freshRecord(), 5: freshRecord(), 6: freshRecord() }, saved: null, savedAt: 0 });

  // A finished game counts as a play; a game that used a help never raises the best score.
  function applyResult(p, r, now) {
    const rec = p.records[r.size];
    const records = { ...p.records, [r.size]: {
      best: r.helped ? rec.best : Math.max(rec.best, r.score),
      bestTile: Math.max(rec.bestTile, r.maxTile),
      plays: rec.plays + 1,
    } };
    return { records, saved: null, savedAt: now };
  }

  const withSaved = (p, saved, now) => ({ ...p, saved, savedAt: now });

  // The newer saved game wins: a lazy remote save may lag behind the session copy.
  const newer = (a, b) => ((b && b.savedAt > a.savedAt) ? { ...a, saved: b.saved, savedAt: b.savedAt } : a);

  const int = (v, lo, hi, dflt) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : dflt);
  const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});

  function normalizeSaved(x) {
    const o = obj(x);
    const board = B.deserialize(o);
    if (!board || typeof o.id !== 'string' || !o.id) return null;
    const prev = o.prev && B.deserialize({ size: board.size, cells: o.prev.cells, score: o.prev.score });
    return {
      id: o.id.slice(0, 64), ...board,
      prev: prev ? { cells: prev.cells, score: prev.score } : null,
      undos: int(o.undos, 0, MAX_UNDOS, 0),
      cleared: o.cleared === true,
      helped: o.helped === true || o.cleared === true || int(o.undos, 0, MAX_UNDOS, 0) > 0,
      reached: o.reached === true,
    };
  }

  function normalize(x) {
    const o = obj(x), recs = obj(o.records), out = fresh();
    for (const n of B.SIZES) {
      const r = obj(recs[n]);
      out.records[n] = { best: int(r.best, 0, Number.MAX_SAFE_INTEGER, 0), bestTile: int(r.bestTile, 0, 2 ** 20, 0), plays: int(r.plays, 0, Number.MAX_SAFE_INTEGER, 0) };
    }
    out.saved = normalizeSaved(o.saved);
    out.savedAt = int(o.savedAt, 0, Number.MAX_SAFE_INTEGER, 0);
    return out;
  }

  const api = { MAX_UNDOS, fresh, applyResult, withSaved, newer, normalize, normalizeSaved };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MergeProgress = api;
})(typeof window !== 'undefined' ? window : globalThis);
