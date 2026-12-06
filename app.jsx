function App() {
  const [screen, setScreen] = React.useState('main');
  const [result, setResult] = React.useState(null);
  const [run, setRun] = React.useState(null);
  const [user, setUser] = React.useState(null);
  const [store, setStore] = React.useState(ProgressStore.get);
  const [size, setSize] = React.useState(() => (ProgressStore.get().progress.saved || { size: 4 }).size);
  const finishedRef = React.useRef(new Set());

  React.useEffect(() => ProgressStore.subscribe(setStore), []);
  React.useEffect(() => {
    if (!FIREBASE_READY) { Coins.refresh(); return; }
    return auth.onAuthStateChanged(async u => {
      Coins.refresh();
      if (u && !u.isAnonymous) {
        const name = await window.fetchUserNickname(u.uid);
        setUser({ uid: u.uid, name, guest: false });
      } else {
        setUser(isGuest && currentUser ? { uid: currentUser.uid, name: currentUser.displayName, guest: true } : null);
      }
    });
  }, []);
  React.useEffect(() => {
    ProgressStore.setIdentity(user && { uid: user.uid, guest: user.guest });
    Coins.refresh();
  }, [user && user.uid, user && user.guest]);

  const playing = screen === 'game';
  React.useEffect(() => { GameHub.setPlaying(playing); }, [playing]);
  React.useEffect(() => {
    if (!playing) return;
    const confirmLeave = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', confirmLeave);
    return () => window.removeEventListener('beforeunload', confirmLeave);
  }, [playing]);

  const play = game => {
    setRun(r => ({ key: (r ? r.key : 0) + 1, game }));
    setScreen('game');
  };
  const startGame = n => {
    const saved = ProgressStore.get().progress.saved;
    if (saved && screen === 'main' && !window.confirm(`이어 하던 판(${saved.size}×${saved.size}, ${MS_num(saved.score)}점)은 없어집니다. 새로 시작할까요?`)) return;
    const game = newGame(n);
    setSize(n);
    ProgressStore.commit(p => MergeProgress.withSaved(p, game, Date.now()));
    play(game);
  };
  const resume = () => {
    const saved = ProgressStore.get().progress.saved;
    if (saved) { setSize(saved.size); play(saved); }
  };
  const toMain = () => setScreen('main');
  const handleSave = (game, urgent) => ProgressStore.commit(p => MergeProgress.withSaved(p, game, Date.now()), { lazy: !urgent });

  // One grant per finished game: the game id keys both the record commit and the coin grants.
  const handleFinish = game => {
    const id = game.id;
    if (finishedRef.current.has(id)) return;
    finishedRef.current.add(id);
    const best = ProgressStore.get().progress.records[game.size].best;
    const report = { size: game.size, score: game.score, maxTile: Board2048.maxTile(game), helped: game.helped, best, newBest: !game.helped && game.score > best };
    ProgressStore.commit(p => MergeProgress.applyResult(p, report, Date.now()));
    setResult({ id, report, earned: null });
    setScreen('result');
    const reward = CoinRules.reward('merge2048', { score: game.score });
    grantCoins(id, reward > 0 ? '점수 보상' : null, earnCoins(reward, 'merge2048-score'));
    grantCoins(id, '오늘의 첫 판', claimDailyCoins).then(earned => setResult(x => (x && x.id === id ? { ...x, earned } : x)));
  };

  const handleGuest = async name => {
    const nickname = name?.trim() || '게스트' + Math.floor(Math.random() * 9000 + 1000);
    window.resetGuestSession();
    isGuest = true;
    let uid = 'guest-' + Math.random().toString(36).slice(2, 10);
    try {
      uid = (await auth.signInAnonymously()).user.uid;
    } catch (e) {
      console.warn('익명 로그인 실패:', e.code || e.message);
    }
    currentUser = { uid, displayName: nickname };
    Coins.refresh();
    setUser({ uid, name: nickname, guest: true });
  };

  const handleLogout = async () => {
    await window.logout();
    Coins.refresh();
    setUser(null);
    setScreen('main');
  };

  let content;
  if (screen === 'game' && run) {
    content = <GameScreen key={run.key} game={run.game} best={store.progress.records[run.game.size].best} onSave={handleSave} onFinish={handleFinish} onQuit={toMain} onNew={startGame} />;
  } else if (screen === 'result' && result) {
    content = <ResultScreen result={result} store={store} offline={!FIREBASE_READY} onAgain={() => startGame(result.report.size)} onMain={toMain} />;
  } else {
    content = (
      <MainScreen
        user={user}
        offline={!FIREBASE_READY}
        store={store}
        size={size}
        onSize={setSize}
        onStart={startGame}
        onResume={resume}
        onLogin={() => window.login()}
        onLogout={handleLogout}
        onGuest={handleGuest}
        onNickname={name => setUser(u => ({ ...u, name }))}
      />
    );
  }

  return (
    <div style={{
      height: '100%', overflowX: 'hidden', overflowY: playing ? 'hidden' : 'auto',
      background: 'var(--paper)', color: 'var(--ink)', fontFamily: 'var(--font-body)',
    }}>
      {content}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
