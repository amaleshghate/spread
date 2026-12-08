// Calibrates the Pit: runs reference strategies on many seeded sessions of the same engine the page uses.
const E = require('../engine.js');
const N = +process.argv[2] || 2000;
function run(S, policy) {
  const B = E.newBook();
  let st = {};
  for (let t = 0; t < S.P.T; t++) {
    const [bid, ask] = policy(S, B, t, st);
    const f = E.pitStep(S, B, t, bid, ask);
    if (st.obs) st.obs(f);
  }
  return E.pitSummary(S, B);
}
const policies = {
  'static 100 ±0.20': () => [99.8, 100.2],
  'static 100 ±0.50': () => [99.5, 100.5],
  'knows V, ±0.10 (oracle)': (S, B, t) => [S.V[t] - 0.1, S.V[t] + 0.1],
  'flow-follower k=0.03 ±0.20': (S, B, t, st) => {
    if (st.m === undefined) { st.m = 100; st.obs = f => { if (f) st.m -= 0.03 * f.s * f.q; }; }
    return [st.m - 0.2, st.m + 0.2];
  },
};
const res = {};
for (const k of Object.keys(policies)) res[k] = [];
res['house bot'] = [];
for (let i = 0; i < N; i++) {
  const S = E.genPit(1000 + i);
  for (const k of Object.keys(policies)) res[k].push(run(S, policies[k]));
  res['house bot'].push(E.pitSummary(S, E.runBot(S)));
}
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
console.log(`sessions: ${N}`);
console.log('strategy'.padEnd(32), 'P&L mean', '  sd', ' win%', ' spread', 'adverse', '  inv', ' lots');
for (const [k, r] of Object.entries(res)) {
  const p = r.map(x => x.pnl);
  console.log(k.padEnd(32), mean(p).toFixed(1).padStart(8), sd(p).toFixed(1).padStart(5),
    (100 * p.filter(x => x > 0).length / p.length).toFixed(0).padStart(5),
    mean(r.map(x => x.spread)).toFixed(1).padStart(7), mean(r.map(x => x.adverse)).toFixed(1).padStart(7),
    mean(r.map(x => x.inventory)).toFixed(1).padStart(5), mean(r.map(x => x.lots)).toFixed(0).padStart(5));
}
// identity check: P&L = spread + adverse + inventory
const S = E.genPit(7), B = E.runBot(S), s = E.pitSummary(S, B);
console.log('attribution identity error:', Math.abs(s.pnl - (s.spread + s.adverse + s.inventory)).toExponential(2));
