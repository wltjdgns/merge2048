const GS_NOTE_MS = 3500;
const GS_GAP = 10;
const GS_PANEL = 300;
const GS_BANNER_MS = 2600;
const GS_PRICES = { undo: CoinRules.price('merge2048', 'undo'), clear: CoinRules.price('merge2048', 'clear') };
const GS_KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down' };

const GS_button = {
  minHeight: 44, minWidth: 44, padding: '0 14px', borderRadius: 12, border: '1px solid var(--hairline)', background: 'var(--paper-warm)',
  color: 'var(--ink)', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 15, cursor: 'pointer',
  touchAction: 'manipulation', userSelect: 'none', boxSizing: 'border-box', whiteSpace: 'nowrap',
};
const GS_toast = { margin: 0, padding: '8px 14px', borderRadius: 12, background: 'var(--label-bg)', color: 'var(--label-ink)', fontSize: 15, fontWeight: 600 };
const GS_board = g => ({ size: g.size, cells: g.cells, score: g.score });

function newGame(size) {
  return { id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8), ...Board2048.create(size), prev: null, undos: 0, cleared: false, helped: false, reached: false };
}

function GS_Help({ item, label, sub, disabled, onClick }) {
  return (
    <button data-help={item} disabled={disabled} onClick={onClick} style={{
      ...GS_button, flex: 1, minHeight: 52, padding: '4px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
      color: disabled ? 'var(--ink-mute)' : 'var(--ink)', borderColor: disabled ? 'var(--hairline)' : 'var(--coin)', cursor: disabled ? 'not-allowed' : 'pointer',
    }}>
      <span style={{ fontSize: 14 }}>{label}</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'var(--ink-mute)' }}>
        <span style={{ width: 10, height: 10, borderRadius: '50%', background: disabled ? 'var(--hairline)' : 'var(--coin)' }} />{GS_PRICES[item]}{sub ? ' · ' + sub : ''}
      </span>
    </button>
  );
}

function GS_Score({ label, value, float }) {
  return (
    <div style={{ position: 'relative', flex: 1, minWidth: 0, padding: '6px 12px', borderRadius: 12, background: 'var(--paper-warm)', border: '1px solid var(--hairline)', textAlign: 'center' }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-mute)' }}>{label}</div>
      <div data-score={label} style={{ fontFamily: 'var(--font-num)', fontSize: 22, fontWeight: 800, lineHeight: 1.15, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{MS_num(value)}</div>
      {float && <span key={float.k} className="mt-float" style={{ position: 'absolute', right: 10, top: '50%', fontFamily: 'var(--font-num)', fontWeight: 800, fontSize: 16, color: 'var(--accent)', pointerEvents: 'none' }}>+{float.n}</span>}
    </div>
  );
}

function GameScreen({ game: initial, best = 0, onSave, onFinish, onQuit, onNew }) {
  const gameRef = React.useRef(initial);
  const [game, setGame] = React.useState(initial);
  const [step, setStep] = React.useState(null);
  const [shake, setShake] = React.useState(0);
  const [float, setFloat] = React.useState(null);
  const [banner, setBanner] = React.useState(false);
  const [note, setNote] = React.useState(null);
  const [spending, setSpending] = React.useState(false);
  const [box, setBox] = React.useState({ side: 0, wide: false });
  const spendingRef = React.useRef(false);
  const mountedRef = React.useRef(true);
  const seqRef = React.useRef(0);
  const rootRef = React.useRef(null);
  const headRef = React.useRef(null);
  const scoreRef = React.useRef(null);
  const titleRef = React.useRef(null);
  const helpRef = React.useRef(null);
  const timers = React.useRef({}).current;
  const coins = useCoins();

  const later = (name, ms, fn) => { clearTimeout(timers[name]); timers[name] = setTimeout(() => mountedRef.current && fn(), ms); };
  const flash = text => { setNote(text); later('note', GS_NOTE_MS, () => setNote(null)); };

  const apply = (next, s, urgent) => {
    gameRef.current = next;
    setGame(next);
    setStep({ seq: ++seqRef.current, ...s });
    onSave && onSave(next, urgent);
  };

  const doMove = dir => {
    const g = gameRef.current;
    if (spendingRef.current) return false;
    const r = Board2048.move(GS_board(g), dir, Math.random);
    if (!r.moved) { setShake(k => k + 1); return false; }
    const next = { ...g, cells: r.state.cells, score: r.state.score, prev: { cells: g.cells, score: g.score } };
    if (!g.reached && Board2048.maxTile(r.state) >= 2048) {
      next.reached = true;
      setBanner(true);
      later('banner', GS_BANNER_MS, () => setBanner(false));
    }
    apply(next, { kind: 'move', moves: r.moves, merges: r.merges, spawned: r.spawned });
    if (r.gained) setFloat({ k: seqRef.current, n: r.gained });
    return true;
  };

  React.useEffect(() => {
    mountedRef.current = true;
    const onKey = e => {
      const dir = GS_KEYS[e.code];
      if (!dir || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      e.preventDefault();
      doMove(dir);
    };
    window.addEventListener('keydown', onKey);
    if (window.__mergeHarness) {
      window.__game = () => gameRef.current;
      window.__move = doMove;
    }
    return () => { mountedRef.current = false; window.removeEventListener('keydown', onKey); Object.values(timers).forEach(clearTimeout); };
  }, []);

  // The board takes what is left once the fixed parts (header, scores, helps) have their natural height.
  React.useEffect(() => {
    const root = rootRef.current;
    const update = () => {
      const w = root.clientWidth, h = root.clientHeight;
      const wide = w >= h * 1.2;
      const fixed = wide ? 0 : [headRef, titleRef, scoreRef, helpRef].reduce((t, r) => t + (r.current ? r.current.offsetHeight : 0), 0) + 4 * GS_GAP;
      const side = wide ? Math.min(h - 24, w - 32 - GS_PANEL - 28, 680) : Math.min(w - 24, h - 20 - fixed, 560);
      setBox({ side: Math.max(0, Math.floor(side)), wide });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(root);
    return () => ro.disconnect();
  }, []);

  const board = GS_board(game);
  const over = Board2048.isOver(board);
  const canClear = !game.cleared && !!Board2048.clearSmallest(board);
  const canUndo = !!game.prev && game.undos < MergeProgress.MAX_UNDOS;

  // Spend first, then apply; if the help no longer applies (or the screen is gone), the coins go back.
  const buyHelp = async item => {
    if (spendingRef.current) return;
    spendingRef.current = true;
    setSpending(true);
    const price = GS_PRICES[item];
    try {
      const { value: paid, ok } = await coinStatus(Coins.spend(price, 'merge2048-' + item));
      if (!paid) {
        if (!ok && mountedRef.current) flash('코인을 쓰지 못했습니다. 잠시 후 다시 시도해 주세요.');
        return;
      }
      const g = gameRef.current;
      let next = null;
      if (mountedRef.current) {
        if (item === 'undo' && g.prev && g.undos < MergeProgress.MAX_UNDOS) {
          next = { ...g, cells: g.prev.cells, score: g.prev.score, prev: null, undos: g.undos + 1, helped: true };
        } else if (item === 'clear' && !g.cleared) {
          const c = Board2048.clearSmallest(GS_board(g));
          if (c) next = { ...g, cells: c.cells, prev: null, cleared: true, helped: true };
        }
      }
      if (!next) {
        Coins.earn(price, 'merge2048-refund');
        return;
      }
      apply(next, { kind: 'reset' }, true);
    } finally {
      spendingRef.current = false;
      if (mountedRef.current) setSpending(false);
    }
  };

  const restart = () => {
    if (window.confirm('지금 판을 그만두고 새로 시작할까요? 이번 판은 기록에 남지 않습니다.')) onNew && onNew(game.size);
  };

  const shownBest = game.helped ? best : Math.max(best, game.score);
  const { side, wide } = box;

  const header = (
    <div ref={headRef} style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%' }}>
      <span data-hud="size" style={{ fontFamily: 'var(--font-num)', fontWeight: 800, fontSize: 16, color: 'var(--ink-soft)', whiteSpace: 'nowrap' }}>{game.size}×{game.size}</span>
      <CoinPill />
      <span style={{ flex: 1 }} />
      <button style={{ ...GS_button, padding: '0 10px' }} onClick={restart}>새 게임</button>
      <button style={{ ...GS_button, padding: '0 10px' }} onClick={onQuit}>나가기</button>
    </div>
  );
  const scores = (
    <div ref={scoreRef} style={{ display: 'flex', gap: 8, width: '100%' }}>
      <GS_Score label="점수" value={game.score} float={float} />
      <GS_Score label="최고" value={shownBest} />
    </div>
  );
  const helps = (
    <div ref={helpRef} data-controls style={{ display: 'flex', gap: 8, width: '100%' }}>
      <GS_Help item="undo" label="되돌리기" sub={`${MergeProgress.MAX_UNDOS - game.undos}번 남음`}
        disabled={spending || !canUndo || coins < GS_PRICES.undo} onClick={() => buyHelp('undo')} />
      <GS_Help item="clear" label="작은 타일 지우기" sub={game.cleared ? '사용함' : '한 번'}
        disabled={spending || !canClear || coins < GS_PRICES.clear} onClick={() => buyHelp('clear')} />
    </div>
  );
  const boardBox = (
    <div data-game-area style={{ position: 'relative', width: side, height: side, flexShrink: 0 }}>
      {side > 0 && (
        <BoardView size={game.size} cells={game.cells} step={step} side={side} shake={shake} onSwipe={doMove}>
          {over && (
            <div data-over className="mt-veil" style={{ position: 'absolute', inset: 0, zIndex: 5, borderRadius: 'inherit', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 16, textAlign: 'center', background: 'color-mix(in srgb, var(--veil) 72%, transparent)', backdropFilter: 'blur(3px)', WebkitBackdropFilter: 'blur(3px)' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: Math.max(20, Math.min(30, side * 0.075)), fontWeight: 800, color: 'var(--ink)' }}>더 움직일 수 없습니다</div>
              <div style={{ fontSize: 15, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums' }}>점수 {MS_num(game.score)} · 가장 큰 타일 {MS_num(Board2048.maxTile(board))}</div>
              <div style={{ width: 'min(220px, 80%)', marginTop: 4 }}><PrimaryButton onClick={() => onFinish && onFinish(gameRef.current)}>결과 보기</PrimaryButton></div>
              {(canUndo || canClear) && <div style={{ fontSize: 13, color: 'var(--ink-mute)' }}>도움으로 이어 갈 수도 있습니다</div>}
            </div>
          )}
        </BoardView>
      )}
      {banner && <div data-banner className="mt-banner" style={{ position: 'absolute', left: '50%', top: 10, zIndex: 6, padding: '6px 16px', borderRadius: 999, background: 'var(--t2048)', color: 'var(--tile-ink-dark)', fontWeight: 800, fontSize: 15, whiteSpace: 'nowrap', boxShadow: '0 6px 20px -4px var(--t2048)', pointerEvents: 'none' }}>2048 달성</div>}
      {note && (
        <div data-hint style={{ position: 'absolute', left: 0, right: 0, bottom: 8, zIndex: 7, display: 'flex', justifyContent: 'center', padding: '0 12px', pointerEvents: 'none' }}>
          <p data-note="coin-failed" style={{ ...GS_toast, background: 'var(--danger)', color: 'var(--paper)' }}>{note}</p>
        </div>
      )}
    </div>
  );

  return (
    <div ref={rootRef} style={{
      height: '100%', boxSizing: 'border-box', overflow: 'hidden', display: 'flex', fontFamily: 'var(--font-body)',
      background: 'radial-gradient(120% 70% at 50% 0%, var(--paper-warm), var(--paper) 60%)',
      flexDirection: wide ? 'row' : 'column', alignItems: 'center', justifyContent: 'center', gap: wide ? 28 : GS_GAP, padding: wide ? '12px 16px' : '10px 12px',
    }}>
      {wide ? (
        <>
          {boardBox}
          <div style={{ flexShrink: 0, width: GS_PANEL, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-0.02em' }}>숫자 합치기</div>
            {header}{scores}{helps}
          </div>
        </>
      ) : (
        <>
          <div style={{ width: '100%', maxWidth: 560, flexShrink: 0 }}>{header}</div>
          <div style={{ flex: 1, minHeight: 0, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: GS_GAP }}>
            <div ref={titleRef} style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-0.02em', lineHeight: 1.2 }}>숫자 합치기</div>
            <div style={{ width: side || '100%', maxWidth: 560 }}>{scores}</div>
            {boardBox}
            <div style={{ width: side || '100%', maxWidth: 560 }}>{helps}</div>
          </div>
        </>
      )}
    </div>
  );
}

Object.assign(window, { GameScreen, newGame });
