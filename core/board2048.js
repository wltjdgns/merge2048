(function (root) {
  'use strict';
  const SIZES = [4, 5, 6];
  const DIRS = ['left', 'right', 'up', 'down'];

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function spawnInto(cells, rand) {
    const empty = [];
    for (let i = 0; i < cells.length; i++) if (!cells[i]) empty.push(i);
    if (!empty.length) return null;
    const index = empty[Math.min(empty.length - 1, Math.floor(rand() * empty.length))];
    const value = rand() < 0.9 ? 2 : 4;
    cells[index] = value;
    return { index, value };
  }

  function create(size, rand = Math.random) {
    if (!SIZES.includes(size)) throw new Error('bad size: ' + size);
    const cells = Array(size * size).fill(0);
    spawnInto(cells, rand);
    spawnInto(cells, rand);
    return { size, cells, score: 0 };
  }

  // Cell indices of each line, listed from the edge the tiles slide toward.
  function lines(n, dir) {
    const out = [];
    for (let a = 0; a < n; a++) {
      const line = [];
      for (let b = 0; b < n; b++) {
        const k = dir === 'left' || dir === 'up' ? b : n - 1 - b;
        line.push(dir === 'left' || dir === 'right' ? a * n + k : k * n + a);
      }
      out.push(line);
    }
    return out;
  }

  function move(state, dir, rand = Math.random, opts = {}) {
    if (!DIRS.includes(dir)) throw new Error('bad dir: ' + dir);
    const n = state.size, src = state.cells;
    const cells = Array(n * n).fill(0);
    const moves = [], merges = [];
    let gained = 0, moved = false;
    for (const line of lines(n, dir)) {
      let t = 0, open = -1, openMove = null;
      for (const from of line) {
        const v = src[from];
        if (!v) continue;
        if (open >= 0 && cells[line[open]] === v) {
          const at = line[open];
          cells[at] = v * 2;
          gained += v * 2;
          openMove.merged = true;
          moves.push({ from, to: at, value: v, merged: true });
          merges.push({ at, value: v * 2 });
          open = -1;
          moved = true;
        } else {
          const to = line[t];
          cells[to] = v;
          openMove = { from, to, value: v, merged: false };
          moves.push(openMove);
          if (to !== from) moved = true;
          open = t;
          t++;
        }
      }
    }
    if (!moved) return { state, moved: false, gained: 0, merges: [], moves, spawned: null };
    const spawned = opts.spawn === false ? null : spawnInto(cells, rand);
    return { state: { size: n, cells, score: state.score + gained }, moved: true, gained, merges, moves, spawned };
  }

  function canMove(state) {
    const n = state.size, c = state.cells;
    for (let r = 0; r < n; r++) {
      for (let k = 0; k < n; k++) {
        const v = c[r * n + k];
        if (!v) return true;
        if (k + 1 < n && c[r * n + k + 1] === v) return true;
        if (r + 1 < n && c[(r + 1) * n + k] === v) return true;
      }
    }
    return false;
  }

  const isOver = state => !canMove(state);
  const maxTile = state => state.cells.reduce((m, v) => (v > m ? v : m), 0);

  function clearSmallest(state) {
    const tiles = state.cells.filter(Boolean);
    if (!tiles.length) return null;
    const low = Math.min(...tiles);
    if (tiles.filter(v => v !== low).length < 3) return null;
    return { size: state.size, cells: state.cells.map(v => (v === low ? 0 : v)), score: state.score };
  }

  const serialize = state => ({ size: state.size, cells: [...state.cells], score: state.score });
  const isTile = v => v === 0 || (Number.isInteger(v) && v >= 2 && v <= 2 ** 20 && (v & (v - 1)) === 0);

  function deserialize(x) {
    if (!x || typeof x !== 'object' || !SIZES.includes(x.size) || !Array.isArray(x.cells)) return null;
    if (x.cells.length !== x.size * x.size || !x.cells.every(isTile)) return null;
    if (!Number.isSafeInteger(x.score) || x.score < 0) return null;
    return { size: x.size, cells: [...x.cells], score: x.score };
  }

  const api = { SIZES, DIRS, rng, create, move, canMove, isOver, maxTile, clearSmallest, serialize, deserialize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Board2048 = api;
})(typeof window !== 'undefined' ? window : globalThis);
