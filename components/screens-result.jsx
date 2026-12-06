const RS_CARD = { background: 'var(--paper-warm)', border: '1px solid var(--hairline)', borderRadius: 16 };
const RS_LINE = { fontSize: 15, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums', display: 'flex', justifyContent: 'space-between', gap: 12 };

function ResultScreen({ result, store, offline = false, onAgain, onMain }) {
  const { report, earned } = result;
  const bestLine = report.helped
    ? '도움을 써서 최고 점수에는 반영되지 않았습니다.'
    : report.newBest ? '최고 점수를 새로 세웠습니다' : `최고 점수 ${MS_num(report.best)}`;
  return (
    <ScreenPage width={420}>
      <div data-result="outcome" style={{ ...RS_CARD, padding: '18px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
        <div style={{ fontSize: 15, color: 'var(--ink-soft)' }}>{report.size}×{report.size} 판 점수</div>
        <div data-result="score" style={{ fontFamily: 'var(--font-num)', fontSize: 'clamp(44px, 13vw, 60px)', fontWeight: 800, lineHeight: 1.05, letterSpacing: '-0.03em', color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
          {MS_num(report.score)}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 }}>
          <span style={{ fontSize: 15, color: 'var(--ink-soft)' }}>가장 큰 타일</span>
          <MiniTile value={report.maxTile} size={44} />
        </div>
        <div data-result="best" style={{ fontSize: 15, fontWeight: 600, marginTop: 4, color: report.helped ? 'var(--ink-mute)' : report.newBest ? 'var(--good)' : 'var(--ink-soft)' }}>{bestLine}</div>
      </div>
      <div data-result="coins" style={{ ...RS_CARD, padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)' }}>코인</span>
          <CoinPill />
        </div>
        {!earned && <div style={RS_LINE}><span>코인 받는 중</span></div>}
        {earned && earned.lines.map(([label, n]) => <div key={label} data-earned style={RS_LINE}><span>{label}</span><span>+{n}</span></div>)}
        {earned && !earned.error && !earned.lines.length && <div style={RS_LINE}><span>점수 500점마다 코인 1개를 받습니다</span></div>}
        {earned && earned.error && <div style={{ ...RS_LINE, color: 'var(--danger)' }}>코인을 저장하지 못했습니다.</div>}
      </div>
      <StoreNotes store={store} offline={offline} />
      <PrimaryButton onClick={onAgain} disabled={store.loading}>다시 하기</PrimaryButton>
      <PrimaryButton variant="secondary" onClick={onMain}>메인으로</PrimaryButton>
      <AdSlot place="result" style={{ marginTop: 8 }} />
    </ScreenPage>
  );
}

Object.assign(window, { ResultScreen });
