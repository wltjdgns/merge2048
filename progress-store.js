// Active progress for whoever is playing: Google users in Firestore users/{uid}.merge2048 (plus a session copy),
// everyone else in memory + sessionStorage (one entry per identity, gone when the tab closes).
const PST_KEY = 'merge2048-progress';
const PST_TIMEOUT_MS = 10000;
const PST_LAZY_MS = 1500;

const ProgressStore = (() => {
  const readSession = () => { try { return JSON.parse(sessionStorage.getItem(PST_KEY)) || {}; } catch (e) { return {}; } };
  const state = { owner: 'out', progress: MergeProgress.normalize(readSession().out), persistent: false, loading: false, loadFailed: false, saveFailed: false };
  const listeners = new Set();
  let gen = 0, queue = Promise.resolve(), lazy = null;

  const emit = () => { const snap = { ...state }; listeners.forEach(f => f(snap)); };
  const writeSession = () => {
    try {
      const all = readSession();
      all[state.owner] = state.progress;
      sessionStorage.setItem(PST_KEY, JSON.stringify(all));
    } catch (e) { /* storage full or blocked: memory still holds it */ }
  };
  const ref = uid => db.collection('users').doc(uid);
  const timed = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), PST_TIMEOUT_MS))]);

  async function load(uid, my, session) {
    try {
      const remote = await timed(db.runTransaction(async tx => {
        const snap = await tx.get(ref(uid));
        const data = (snap.exists && snap.data()) || {};
        if (data.merge2048) return MergeProgress.normalize(data.merge2048);
        const seeded = MergeProgress.fresh();
        tx.set(ref(uid), { merge2048: seeded }, { merge: true });
        return seeded;
      }));
      if (my !== gen) return;
      Object.assign(state, { progress: MergeProgress.newer(remote, session), persistent: true, loading: false });
    } catch (e) {
      if (my !== gen) return;
      console.error('기록 불러오기 실패:', e);
      Object.assign(state, { loading: false, loadFailed: true });
    }
    emit();
  }

  // id: null (signed out) | { uid, guest }
  function setIdentity(id) {
    const owner = !id ? 'out' : id.guest ? 'guest:' + id.uid : 'user:' + id.uid;
    if (owner === state.owner) return;
    flush();
    const my = ++gen;
    Object.assign(state, { owner, persistent: false, loadFailed: false, saveFailed: false });
    const remote = id && !id.guest && window.FIREBASE_READY;
    const session = readSession()[owner];
    state.progress = remote ? MergeProgress.fresh() : MergeProgress.normalize(session);
    state.loading = !!remote;
    emit();
    if (remote) load(id.uid, my, session && MergeProgress.normalize(session));
  }

  // Writes are queued in order and carry their own uid and value, so a later identity never receives them.
  function save(uid, value, my) {
    queue = queue.then(async () => {
      try {
        await timed(db.runTransaction(async tx => { tx.set(ref(uid), { merge2048: value }, { merge: true }); }));
        if (my === gen && state.saveFailed) { state.saveFailed = false; emit(); }
      } catch (e) {
        console.error('기록 저장 실패:', e);
        if (my === gen) { state.saveFailed = true; emit(); }
      }
    });
    return queue;
  }

  function flush() {
    if (lazy) { clearTimeout(lazy.timer); const l = lazy; lazy = null; save(l.uid, l.value, l.my); }
    return queue;
  }

  // Applies fn to the active progress at once; a remote save follows (debounced when lazy) and only flags failure.
  function commit(fn, opts = {}) {
    if (state.loading) return null;
    const next = fn(state.progress);
    if (!next) return null;
    state.progress = next;
    writeSession();
    if (state.persistent) {
      const uid = state.owner.slice('user:'.length);
      if (lazy) clearTimeout(lazy.timer);
      lazy = { uid, value: next, my: gen, timer: setTimeout(flush, opts.lazy ? PST_LAZY_MS : 0) };
      if (!opts.lazy) flush();
    }
    emit();
    return next;
  }

  if (window.addEventListener) window.addEventListener('pagehide', flush);

  return {
    get: () => ({ ...state }),
    subscribe: f => { listeners.add(f); return () => listeners.delete(f); },
    setIdentity,
    commit,
    flush,
  };
})();

window.ProgressStore = ProgressStore;
