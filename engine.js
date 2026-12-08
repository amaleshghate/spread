/* Spread engine: pure logic, no DOM. Loads in the browser (window.SpreadEngine)
   and in Node (module.exports) so the calibration script tests the same code. */
(function (root) {
  'use strict';

  // ---------- seeded randomness ----------
  function rng(seed) {
    let a = seed >>> 0;
    const next = function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.normal = function () {
      let u = 0, v = 0;
      while (u === 0) u = next();
      while (v === 0) v = next();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    next.int = function (lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); };
    return next;
  }

  const r2 = function (x) { return Math.round(x * 100) / 100; };
  const clamp = function (x, lo, hi) { return Math.max(lo, Math.min(hi, x)); };

  // ---------- interview mode: contracts ----------
  // Settlement values for maths contracts were computed in Python; world facts are standard references.
  const FIXED = [
    { id: 'primes', cat: 'Maths', q: 'How many primes are there below 1000?', unit: 'primes', v: 168, dec: 0, minW: 4,
      hints: ['There are 25 primes below 100.', 'Prime density near n is about 1/ln n, and ln 1000 is about 6.9.'] },
    { id: 'fact100', cat: 'Maths', q: 'How many digits does 100! have?', unit: 'digits', v: 158, dec: 0, minW: 4,
      hints: ['100! ends in 24 zeros.', 'Stirling: ln n! is about n ln n minus n.'] },
    { id: 'zeros', cat: 'Maths', q: 'How many trailing zeros does 1000! have?', unit: 'zeros', v: 249, dec: 0, minW: 4,
      hints: ['Every zero needs a factor of 5.', '100! ends in 24 zeros.'] },
    { id: 'rects', cat: 'Maths', q: 'How many rectangles (squares included) can you find on an 8 by 8 chessboard?', unit: 'rectangles', v: 1296, dec: 0, minW: 20,
      hints: ['The board holds 204 squares.', 'A rectangle is fixed by two horizontal and two vertical grid lines.'] },
    { id: 'epi', cat: 'Maths', q: 'What is e to the power pi?', unit: '', v: 23.14, dec: 2, minW: 0.2,
      hints: ['pi to the power e is about 22.46, and e to the pi is larger.', 'e cubed is about 20.09.'] },
    { id: 'digsum', cat: 'Maths', q: 'What is the sum of the digits of 2 to the power 100?', unit: '', v: 115, dec: 0, minW: 4,
      hints: ['2 to the 100 has 31 digits.', 'A random digit averages 4.5, but the leading digit is a 1.'] },
    { id: 'derange', cat: 'Maths', q: 'In how many ways can 7 letters go into 7 envelopes so that none is in its own envelope?', unit: 'ways', v: 1854, dec: 0, minW: 20,
      hints: ['7! is 5040.', 'The share of such arrangements tends to 1/e.'] },
    { id: 'parts', cat: 'Maths', q: 'In how many ways can 20 be written as a sum of positive integers, ignoring order?', unit: 'partitions', v: 627, dec: 0, minW: 10,
      hints: ['For 10 the answer is 42.', 'For 15 the answer is 176.'] },
    { id: 'bday', cat: 'Probability', q: 'In a room of 30 people, what is the chance (in %) that two share a birthday?', unit: '%', v: 70.6, dec: 1, minW: 2,
      hints: ['With 23 people it is just over 50%.', 'With 40 people it is about 89%.'] },
    { id: 'coupon', cat: 'Probability', q: 'How many rolls of a fair die do you expect to need to see all six faces?', unit: 'rolls', v: 14.7, dec: 1, minW: 0.5,
      hints: ['Once you have five faces, the last new one takes 6 rolls on average.', 'Think of it as six waiting times added together.'] },
    { id: 'fib30', cat: 'Maths', q: 'What is the 30th Fibonacci number (F1 = F2 = 1)?', unit: '', v: 832040, dec: 0, minW: 5000,
      hints: ['F20 is 6765.', 'Each term is about 1.618 times the one before.'] },
    { id: 'everest', cat: 'World', q: 'How tall is Mount Everest, in metres?', unit: 'm', v: 8849, dec: 0, minW: 40,
      hints: ['K2 is 8611 m.', 'Nepal and China remeasured it together in 2020.'] },
    { id: 'qutub', cat: 'World', q: 'How tall is the Qutub Minar, in metres?', unit: 'm', v: 72.5, dec: 1, minW: 2,
      hints: ['It has five storeys.', 'India Gate is 42 m tall.'] },
    { id: 'loksabha', cat: 'World', q: 'How many elected seats does the Lok Sabha have?', unit: 'seats', v: 543, dec: 0, minW: 10,
      hints: ['Uttar Pradesh alone elects 80.', 'The Rajya Sabha can have at most 250 members.'] },
    { id: 'unity', cat: 'World', q: 'How tall is the Statue of Unity, in metres?', unit: 'm', v: 182, dec: 0, minW: 5,
      hints: ['It is the tallest statue in the world.', 'The Statue of Liberty itself is about 46 m.'] },
    { id: 'un', cat: 'World', q: 'How many member states does the United Nations have?', unit: 'states', v: 193, dec: 0, minW: 4,
      hints: ['South Sudan, in 2011, was the latest to join.', 'FIFA has 211 member associations.'] },
    { id: 'bones', cat: 'World', q: 'How many bones are in an adult human body?', unit: 'bones', v: 206, dec: 0, minW: 4,
      hints: ['A newborn has around 270 to 300.', 'Each hand has 27.'] },
    { id: 'sound', cat: 'World', q: 'What is the speed of sound in dry air at 20 °C, in m/s?', unit: 'm/s', v: 343, dec: 0, minW: 5,
      hints: ['Thunder three seconds after lightning means the strike was about 1 km away.', 'At airliner cruising altitude it drops to about 295 m/s.'] },
    { id: 'pitch', cat: 'World', q: 'How long is a cricket pitch from stumps to stumps, in metres?', unit: 'm', v: 20.12, dec: 2, minW: 0.3,
      hints: ['A yard is 0.9144 m.', 'It is a round number of yards.'] }
  ];

  const FACES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  // Random contracts: settlement drawn per game, revealed piece by piece like the classic desk game.
  function randomContract(kind, R) {
    if (kind === 'dice5') {
      const d = [1, 2, 3, 4, 5].map(function () { return R.int(1, 6); });
      return { id: 'dice5', cat: 'Dice', q: 'Sum of five dice I just rolled.', unit: '', v: d.reduce(function (a, b) { return a + b; }, 0), dec: 0, minW: 2,
        secret: 'dice ' + d.join(', '),
        reveal: { 2: 'Die 1 shows ' + d[0] + '.', 3: 'Die 2 shows ' + d[1] + '.', 4: 'Die 3 shows ' + d[2] + '.', 5: 'Die 4 shows ' + d[3] + '.' } };
    }
    if (kind === 'cards3') {
      const deck = []; for (let i = 1; i <= 13; i++) for (let s = 0; s < 4; s++) deck.push(i);
      const c = [];
      for (let k = 0; k < 3; k++) c.push(deck.splice(R.int(0, deck.length - 1), 1)[0]);
      return { id: 'cards3', cat: 'Cards', q: 'Sum of three cards drawn from a full deck (A = 1, J = 11, Q = 12, K = 13).', unit: '', v: c[0] + c[1] + c[2], dec: 0, minW: 3,
        secret: 'cards ' + c.map(function (x) { return FACES[x - 1]; }).join(', '),
        reveal: { 3: 'Card 1 is ' + FACES[c[0] - 1] + '.', 5: 'Card 2 is ' + FACES[c[1] - 1] + '.' } };
    }
    const d = [1, 2, 3].map(function () { return R.int(1, 6); });
    return { id: 'dice3x', cat: 'Dice', q: 'Product of three dice I just rolled.', unit: '', v: d[0] * d[1] * d[2], dec: 0, minW: 4,
      secret: 'dice ' + d.join(', '),
      reveal: { 3: 'Die 1 shows ' + d[0] + '.', 5: 'Die 2 shows ' + d[1] + '.' } };
  }

  function contractFor(id, seed) {
    const R = rng(seed);
    if (id === 'dice5' || id === 'cards3' || id === 'dice3x') return randomContract(id, R);
    const c = FIXED.find(function (x) { return x.id === id; });
    return Object.assign({}, c, { reveal: { 3: c.hints[0], 5: c.hints[1] } });
  }

  const ROUNDS = 5;
  const MAXLOT = 10;
  // The trader demands a tighter market as the game goes on.
  const WFRAC = [0.30, 0.25, 0.20, 0.16, 0.12];
  function maxWidth(c, round, mid) { return Math.max(c.minW, WFRAC[round - 1] * Math.abs(mid)); }

  // Rule-based trader: used when Claude is unavailable and as a sanity reference.
  function ruleTrader(c, bid, ask, R) {
    const scale = Math.max(c.minW, 0.08 * Math.abs(c.v));
    const eb = c.v - ask, es = bid - c.v;
    if (eb > 0) return { action: 'buy', size: clamp(Math.round(2 + 8 * eb / scale), 1, MAXLOT), line: eb > scale ? 'Your offer is a gift. I will take all of it.' : 'I like your offer. Buying.' };
    if (es > 0) return { action: 'sell', size: clamp(Math.round(2 + 8 * es / scale), 1, MAXLOT), line: es > scale ? 'That bid is far too high. Selling you all of it.' : 'I will hit your bid.' };
    if (R() < 0.25) {
      const side = (ask - c.v) < (c.v - bid) ? 'buy' : 'sell';
      return { action: side, size: R.int(1, 2), line: 'A small one, just to keep you honest.' };
    }
    return { action: 'pass', size: 0, line: ['Nothing for me there.', 'I will pass.', 'Fair enough, no trade.'][R.int(0, 2)] };
  }

  // Interview P&L and stats from the round log.
  function interviewStats(c, log) {
    let pos = 0, cash = 0, lots = 0, inside = 0, moved = 0, movedRight = 0;
    for (let i = 0; i < log.length; i++) {
      const L = log[i];
      if (L.bid <= c.v && c.v <= L.ask) inside++;
      if (L.action === 'buy') { pos -= L.size; cash += L.size * L.ask; lots += L.size; }
      if (L.action === 'sell') { pos += L.size; cash -= L.size * L.bid; lots += L.size; }
      if (i > 0 && log[i - 1].action !== 'pass') {
        const dm = (L.bid + L.ask) / 2 - (log[i - 1].bid + log[i - 1].ask) / 2;
        moved++;
        if ((log[i - 1].action === 'buy' && dm > 0) || (log[i - 1].action === 'sell' && dm < 0)) movedRight++;
      }
    }
    const pnl = cash + pos * c.v;
    const w0 = log.length ? (log[0].ask - log[0].bid) / Math.max(1e-9, Math.abs((log[0].ask + log[0].bid) / 2)) : 0;
    const mids = log.map(function (L) { return (L.bid + L.ask) / 2; });
    const errFirst = mids.length ? (mids[0] - c.v) / Math.abs(c.v) : 0;
    const errLast = mids.length ? (mids[mids.length - 1] - c.v) / Math.abs(c.v) : 0;
    return { pos: pos, cash: cash, pnl: pnl, lots: lots, inside: inside, moved: moved, movedRight: movedRight, w0: w0, errFirst: errFirst, errLast: errLast };
  }

  // Plain coaching when Claude is not available.
  function ruleDebrief(c, log, s) {
    const out = [];
    const pct = function (x) { return Math.round(Math.abs(x) * 100) + '%'; };
    out.push('Your opening market was ' + pct(s.w0) + ' wide and its mid was ' + pct(s.errFirst) + (s.errFirst > 0 ? ' above' : ' below') + ' the answer. ' +
      (Math.abs(s.errFirst) * 2 < s.w0 ? 'The answer sat inside it, which is what an opening market is for.' : 'The answer sat outside it, so an informed trader had a free option.'));
    if (s.moved) out.push('After a trade you moved your mid the right way ' + s.movedRight + ' of ' + s.moved + (s.moved === 1 ? ' time. ' : ' times. ') +
      (s.movedRight < s.moved ? 'A fill from someone who knows more is information: lift your mid after you are lifted, lower it after you are hit.' : 'Good. You treated each fill as information.'));
    else if (s.lots === 0) out.push('The trader passed every round, so your markets always contained the answer. That is safe; now try a tighter one and see if it still holds.');
    else out.push('The trader only traded on your last market, so there was no fill to react to before the end.');
    out.push('You finished ' + (s.pos === 0 ? 'flat' : (s.pos > 0 ? 'long ' : 'short ') + Math.abs(s.pos) + (Math.abs(s.pos) === 1 ? ' lot' : ' lots')) + ', and the answer was ' + (s.inside) + ' of ' + log.length + ' times inside your market. ' +
      (Math.abs(s.errLast) < Math.abs(s.errFirst) ? 'Your last mid was closer than your first, so your updating worked.' : 'Your last mid was no closer than your first: use the reveals and the fills.'));
    return out;
  }

  // ---------- the pit: market making against order flow ----------
  // Glosten–Milgrom style: hidden value V walks with jumps; noise traders are spread-sensitive,
  // informed traders know V and only trade when your quote is wrong.
  const PIT = { T: 240, tick: 0.05, sigma: 0.04, jumpP: 0.012, jumpLo: 0.8, jumpHi: 1.6, lambda: 0.6, alpha: 0.25, wMean: 0.30, invMax: 25, V0: 100 };

  function genPit(seed, P) {
    P = P || PIT;
    const R = rng(seed);
    const V = [P.V0], arr = [], jumps = [];
    for (let t = 0; t < P.T; t++) {
      const a = R() < P.lambda, inf = R() < P.alpha, side = R() < 0.5 ? 1 : -1;
      const w = -P.wMean * Math.log(1 - R()), sz = R.int(1, 3);
      arr.push({ a: a, inf: inf, side: side, w: w, sz: sz });
      let dv = P.sigma * R.normal();
      if (R() < P.jumpP) { const j = (R() < 0.5 ? -1 : 1) * (P.jumpLo + R() * (P.jumpHi - P.jumpLo)); dv += j; jumps.push({ t: t + 1, j: j }); }
      V.push(V[t] + dv);
    }
    return { V: V, arr: arr, jumps: jumps, P: P, seed: seed };
  }

  function newBook() { return { inv: 0, cash: 0, spread: 0, adverse: 0, inventory: 0, fills: [], quotes: [], lots: 0 }; }

  // One tick: the arrival (if any) trades against quote {bid, ask}; then value moves.
  function pitStep(S, B, t, bid, ask) {
    const P = S.P, A = S.arr[t], Vt = S.V[t];
    const mid = (bid + ask) / 2, half = (ask - bid) / 2;
    let fill = null;
    B.quotes.push([bid, ask]);
    if (A.a) {
      let side = 0, q = 0;
      if (A.inf) {
        if (Vt - ask > 0) { side = 1; q = Math.min(5, 1 + Math.floor((Vt - ask) / 0.1)); }
        else if (bid - Vt > 0) { side = -1; q = Math.min(5, 1 + Math.floor((bid - Vt) / 0.1)); }
      } else if (half <= A.w) { side = A.side; q = A.sz; }
      // side = +1: aggressor buys at our ask (we sell). Respect our inventory limit.
      if (side === 1 && B.inv - q < -P.invMax) q = Math.max(0, B.inv + P.invMax);
      if (side === -1 && B.inv + q > P.invMax) q = Math.max(0, P.invMax - B.inv);
      if (side && q > 0) {
        const s = -side;            // our signed direction: +1 we bought
        const px = s > 0 ? bid : ask;
        B.inv += s * q; B.cash -= s * q * px; B.lots += q;
        B.spread += s * q * (mid - px);
        B.adverse += s * q * (Vt - mid);
        fill = { t: t, s: s, q: q, px: px, inf: A.inf };
        B.fills.push(fill);
      }
    }
    B.inventory += B.inv * (S.V[t + 1] - Vt);
    return fill;
  }

  function pitPnl(S, B, t) { return B.cash + B.inv * S.V[Math.min(t, S.V.length - 1)]; }

  // House bot: learns value from flow (each lot nudges its estimate, Glosten–Milgrom style),
  // skews for inventory and widens after one-sided flow, in the spirit of Avellaneda–Stoikov (2008).
  function makeBot(cfg) {
    cfg = Object.assign({ kappa: 0.04, beta: 0.015, h: 0.22, widen: 0.06, run: 0.1, tick: 0.05 }, cfg || {});
    let est = PIT.V0, recent = [];
    return {
      cfg: cfg,
      est: function () { return est; },
      quote: function (B) {
        const imb = recent.reduce(function (a, b) { return a + b; }, 0);
        const h = cfg.h + cfg.widen * Math.min(3, Math.abs(imb) / 3);
        const r = est - cfg.beta * B.inv;
        const bid = Math.floor((r - h) / cfg.tick + 1e-9) * cfg.tick, ask = Math.ceil((r + h) / cfg.tick - 1e-9) * cfg.tick;
        return [r2(bid), r2(ask)];
      },
      observe: function (fill) {
        const d = fill ? -fill.s : 0;   // +1 when someone bought from us
        if (fill) {
          // Noise traders never trade more than 3 lots, so a 4 or 5 lot clip is informed: its size bounds the edge.
          if (fill.q >= 4) est = fill.px + d * (fill.q === 4 ? 0.35 : 0.5);
          else est += d * cfg.kappa * fill.q;
          const last = recent.slice(-2);
          if (last.length === 2 && last.every(function (x) { return Math.sign(x) === d; })) est += d * cfg.run;
        }
        recent.push(fill ? d * fill.q : 0); if (recent.length > 12) recent.shift();
      }
    };
  }

  function runBot(S, cfg) {
    const B = newBook(), bot = makeBot(cfg);
    for (let t = 0; t < S.P.T; t++) {
      const q = bot.quote(B);
      bot.observe(pitStep(S, B, t, q[0], q[1]));
    }
    return B;
  }

  function pitSummary(S, B) {
    const pnl = pitPnl(S, B, S.P.T);
    const inf = B.fills.filter(function (f) { return f.inf; });
    const err = B.quotes.map(function (q, t) { return Math.abs((q[0] + q[1]) / 2 - S.V[t]); });
    const meanErr = err.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, err.length);
    const meanW = B.quotes.reduce(function (a, q) { return a + (q[1] - q[0]); }, 0) / Math.max(1, B.quotes.length);
    let maxInv = 0, pos = 0;
    for (const f of B.fills) { pos += f.s * f.q; maxInv = Math.max(maxInv, Math.abs(pos)); }
    return { pnl: pnl, spread: B.spread, adverse: B.adverse, inventory: B.inventory, lots: B.lots, fills: B.fills.length,
      informedFills: inf.length, informedLots: inf.reduce(function (a, f) { return a + f.q; }, 0), meanErr: meanErr, meanW: meanW, maxInv: maxInv, endInv: B.inv };
  }

  function pitRuleDebrief(S, me, bot) {
    const f = function (x) { return (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(2); };
    const out = [];
    out.push('You earned ' + Math.abs(me.spread).toFixed(2) + ' from the spread and ' + (me.adverse <= 0 ? 'lost ' : 'made ') + Math.abs(me.adverse).toFixed(2) + ' on trades with informed traders. ' +
      (me.adverse < -me.spread ? 'Adverse selection beat your spread: when one side keeps trading, move your mid toward it.' : 'Your spread paid for the informed flow, which is the core of the job.'));
    out.push('Your mid sat on average ' + me.meanErr.toFixed(2) + ' from the true value (the house bot: ' + bot.meanErr.toFixed(2) + '), with an average width of ' + me.meanW.toFixed(2) + '. ' +
      (me.meanW < 0.2 ? 'Tight markets win noise flow but leave no room for error.' : me.meanW > 0.5 ? 'Very wide markets are safe but most noise traders walk away.' : 'Your width was in a sensible range.'));
    out.push('Your largest inventory was ' + me.maxInv + ' lots and your inventory P&L was ' + f(me.inventory) + '. ' +
      (me.maxInv >= 20 ? 'Skew your quotes to work a position down before it reaches the limit.' : 'You kept your inventory under control.'));
    return out;
  }

  const api = { rng: rng, FIXED: FIXED, contractFor: contractFor, ROUNDS: ROUNDS, MAXLOT: MAXLOT, maxWidth: maxWidth, ruleTrader: ruleTrader,
    interviewStats: interviewStats, ruleDebrief: ruleDebrief, PIT: PIT, genPit: genPit, newBook: newBook, pitStep: pitStep, pitPnl: pitPnl,
    makeBot: makeBot, runBot: runBot, pitSummary: pitSummary, pitRuleDebrief: pitRuleDebrief, r2: r2 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpreadEngine = api;
})(typeof window !== 'undefined' ? window : this);
