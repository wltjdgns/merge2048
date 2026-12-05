const BV_SLIDE_MS = 110;
const BV_SWIPE_PX = 24;
const BV_INKS = { 2: 'dark', 4: 'dark', 8: 'dark', 16: 'dark', 32: 'dark', 2048: 'dark', 4096: 'dark', 8192: 'dark' };

const BV_reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const BV_slideMs = () => (BV_reducedMotion() ? 0 : BV_SLIDE_MS * (window.__mergeSlowMo || 1));

function BV_tileColors(value) {
  const v = Math.min(value, 131072);
  const ink = v === 131072 ? 'var(--t131072-ink)' : BV_INKS[v] ? 'var(--tile-ink-dark)' : 'var(--tile-ink-light)';
  return { '--tc': `var(--t${v})`, '--tk': ink };
}

const BV_FONT = [0.5, 0.5, 0.5, 0.42, 0.33, 0.26, 0.215];
const BV_fontSize = (value, cell) => Math.round(cell * BV_FONT[Math.min(6, String(value).length)]);

function BV_Face({ value, cell, kind }) {
  const cls = 'mt-face' + (kind === 'new' ? ' mt-new' : kind === 'merged' ? ' mt-pop' : '') + (value >= 2048 ? ' mt-hot' : '');
  return (
    <div className={cls} data-value={value} style={{ ...BV_tileColors(value), borderRadius: Math.round(cell * 0.16), fontSize: BV_fontSize(value, cell) }}>
      {value}
    </div>
  );
}

// Static tile for decoration (main screen); same look as a board tile.
function MiniTile({ value, size }) {
  return <div style={{ width: size, height: size }}><BV_Face value={value} cell={size} /></div>;
}

let BV_nextId = 1;
const BV_fromCells = cells => cells.flatMap((value, idx) => (value ? [{ id: BV_nextId++, value, idx, kind: null }] : []));

// Final tiles after a move: travellers keep their id; merged cells and the spawned tile get a fresh one.
function BV_settle(base, step, cells) {
  const byCell = new Map(base.map(t => [t.idx, t]));
  const travel = [], kept = new Map();
  for (const m of step.moves) {
    const t = byCell.get(m.from);
    if (!t) continue;
    travel.push({ ...t, idx: m.to, kind: null });
    if (!m.merged) kept.set(m.to, t.id);
  }
  const merged = new Set(step.merges.map(m => m.at));
  const final = [];
  cells.forEach((value, idx) => {
    if (!value) return;
    if (merged.has(idx)) final.push({ id: BV_nextId++, value, idx, kind: 'merged' });
    else if (step.spawned && step.spawned.index === idx) final.push({ id: BV_nextId++, value, idx, kind: 'new' });
    else final.push({ id: kept.get(idx) || BV_nextId++, value, idx, kind: null });
  });
  return { travel, final };
}

// step: { seq, kind: 'move' | 'reset', moves, merges, spawned }
function BoardView({ size, cells, step, side, shake = 0, onSwipe, children }) {
  const [tiles, setTiles] = React.useState(() => BV_fromCells(cells));
  const baseRef = React.useRef(tiles);
  const timerRef = React.useRef(null);
  const startRef = React.useRef(null);
  const boardRef = React.useRef(null);

  React.useLayoutEffect(() => {
    if (!step) return;
    clearTimeout(timerRef.current);
    if (step.kind !== 'move') {
      baseRef.current = BV_fromCells(cells);
      setTiles(baseRef.current);
      return;
    }
    const { travel, final } = BV_settle(baseRef.current, step, cells);
    baseRef.current = final;
    const ms = BV_slideMs();
    if (!ms) { setTiles(final); return; }
    setTiles(travel);
    timerRef.current = setTimeout(() => setTiles(final), ms);
  }, [step && step.seq]);
  React.useEffect(() => () => clearTimeout(timerRef.current), []);

  React.useEffect(() => {
    const el = boardRef.current;
    if (!el || !shake) return;
    el.classList.remove('mt-shake');
    void el.offsetWidth;
    el.classList.add('mt-shake');
  }, [shake]);

  const gap = Math.max(5, Math.round(side * (size === 4 ? 0.03 : 0.024)));
  const cell = (side - gap * (size + 1)) / size;
  const pos = idx => [gap + (idx % size) * (cell + gap), gap + Math.floor(idx / size) * (cell + gap)];

  const down = e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
  };
  const up = e => {
    const s = startRef.current;
    startRef.current = null;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < BV_SWIPE_PX) return;
    onSwipe && onSwipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  };

  const empty = [];
  for (let i = 0; i < size * size; i++) {
    const [x, y] = pos(i);
    empty.push(<div key={i} style={{ position: 'absolute', left: x, top: y, width: cell, height: cell, borderRadius: Math.round(cell * 0.16), background: 'var(--cell)', boxShadow: 'inset 0 2px 5px var(--cell-shade)' }} />);
  }

  return (
    <div ref={boardRef} data-board={size} onPointerDown={down} onPointerUp={up} onPointerCancel={() => { startRef.current = null; }}
      style={{
        position: 'relative', width: side, height: side, flexShrink: 0, boxSizing: 'border-box', touchAction: 'none', userSelect: 'none',
        WebkitUserSelect: 'none', borderRadius: Math.round(gap * 2.2), background: 'linear-gradient(170deg, var(--board-edge), var(--board) 30%)',
        boxShadow: '0 18px 40px -12px var(--shadow), inset 0 1px 0 var(--board-edge)',
      }}>
      {empty}
      {tiles.map(t => {
        const [x, y] = pos(t.idx);
        return (
          <div key={t.id} data-tile={t.idx} className={'mt-slot' + (t.kind === 'merged' ? ' mt-pop-slot' : '')}
            style={{ width: cell, height: cell, transform: `translate3d(${x}px, ${y}px, 0)` }}>
            <BV_Face value={t.value} cell={cell} kind={t.kind} />
          </div>
        );
      })}
      {children}
    </div>
  );
}

Object.assign(window, { BoardView, MiniTile, BV_SLIDE_MS });
