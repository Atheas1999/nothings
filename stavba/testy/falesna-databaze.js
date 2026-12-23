/* me786: a small Firestore in memory that keeps what is written (the older tests only record the calls).
   falesnaDatabaze(w, data, uid) sets w.firebase; data = { 'path/of/doc': {...} }.
   w.__db = the documents, w.__selhat = (kind, path) => true makes a write or a read from the server fail. */
function falesnaDatabaze(w, data, uid) {
  const db = w.__db = Object.assign({}, data), posl = []; w.__zapisu = 0;
  const TS = '__cas', DEL = '__smaz';
  const rodic = p => p.split('/').slice(0, -1).join('/');
  const dsnap = p => ({ id: p.split('/').pop(), exists: p in db, data: () => p in db ? JSON.parse(JSON.stringify(db[p])) : undefined, metadata: { hasPendingWrites: false, fromCache: false }, ref: mkDoc(p) });
  const qsnap = (p, f) => { const docs = Object.keys(db).filter(k => rodic(k) === p && (!f || f(db[k], k))).sort().map(dsnap); return { docs, size: docs.length, empty: !docs.length, metadata: { hasPendingWrites: false, fromCache: false }, forEach(f) { docs.forEach(f); }, docChanges() { return []; } }; };
  const ohlas = () => posl.forEach(x => setTimeout(() => { if (x.zije) x.cb(x.dok ? dsnap(x.p) : qsnap(x.p, x.f)); }, 1));
  const cisti = d => { const o = {}; Object.keys(d).forEach(k => { if (d[k] !== DEL) o[k] = d[k] === TS ? Date.now() : d[k]; }); return JSON.parse(JSON.stringify(o)); };
  const proved = ops => {
    const kopie = Object.assign({}, db);
    for (const [k, p, d, o] of ops) {
      if (w.__selhat && w.__selhat(k, p)) { Object.keys(db).forEach(x => delete db[x]); Object.assign(db, kopie); return Promise.reject(new Error('unavailable')); }
      w.__zapisu++;
      if (k === 'delete') delete db[p];
      else if (k === 'update') { const n = Object.assign({}, db[p], d); db[p] = cisti(n); }
      else db[p] = cisti(o && o.merge ? Object.assign({}, db[p], d) : d);
    }
    ohlas(); return Promise.resolve();
  };
  const sleduj = (p, dok, f) => (a, b) => { const x = { p, dok, f, cb: typeof a === 'function' ? a : b, zije: true }; posl.push(x); setTimeout(() => x.zije && x.cb(dok ? dsnap(p) : qsnap(p, f)), 5); return () => { x.zije = false; }; };
  // where with == only, orderBy leaves out documents without the field (like Firestore)
  const mkQuery = (p, f) => { const a = g => mkQuery(p, d => (!f || f(d)) && g(d)); return { path: p, where: (k, o, v) => a(d => o !== '==' || typeof k !== 'string' || d[k] === v), orderBy: k => a(d => typeof k !== 'string' || k in d), limit: () => mkQuery(p, f), onSnapshot: sleduj(p, false, f), get: () => w.__selhat && w.__selhat('get', p) ? Promise.reject(new Error('unavailable')) : Promise.resolve(qsnap(p, f)), doc: id => mkDoc(p + '/' + id), add: d => { const id = 'x' + Math.random().toString(36).slice(2); return proved([['set', p + '/' + id, d]]).then(() => mkDoc(p + '/' + id)); } }; };
  const mkDoc = p => ({ path: p, id: p.split('/').pop(), get: () => Promise.resolve(dsnap(p)), onSnapshot: sleduj(p, true), set: (d, o) => proved([['set', p, d, o]]), update: d => proved([['update', p, d]]), delete: () => proved([['delete', p]]), collection: c => mkQuery(p + '/' + c) });
  const davka = () => { const ops = []; const b = { set(r, d, o) { ops.push(['set', r.path, d, o]); return b; }, update(r, d) { ops.push(['update', r.path, d]); return b; }, delete(r) { ops.push(['delete', r.path]); return b; }, get: r => r.get(), commit: () => proved(ops) }; return b; };
  const fs = { collection: mkQuery, doc: mkDoc, batch: davka, runTransaction: f => { const b = davka(); return Promise.resolve(f(b)).then(v => b.commit().then(() => v)); }, enablePersistence: () => Promise.resolve(), settings() {} };
  w.firebase = { apps: [], initializeApp() {}, firestore: Object.assign(() => fs, { FieldValue: { serverTimestamp: () => TS, delete: () => DEL }, Timestamp: { now: () => TS } }) };
  if (uid) {
    try { w.localStorage.setItem('nothings-byl-prihlasen', '1'); } catch (e) {}
    const au = { currentUser: { uid, email: 'x@example.com', providerData: [] }, onAuthStateChanged(cb) { setTimeout(() => cb(au.currentUser), 10); return () => {}; }, onIdTokenChanged() { return () => {}; }, signOut: () => Promise.resolve() };
    w.firebase.auth = Object.assign(() => au, { GoogleAuthProvider: function () {} });
  }
}
if (typeof module !== 'undefined') module.exports = { falesnaDatabaze };
