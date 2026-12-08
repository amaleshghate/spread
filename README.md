# Spread

**Learn market making by trading against Claude.**

Spread is a browser trainer for the skill every trading interview tests and every market maker lives by: quoting a two-sided market when the person across the table knows more than you do.

**Live demo:** https://claude.ai/artifact/9ubB2r1GygVxx8hdkgGuaC
**Demo video (50 s):** [docs/demo.mp4](docs/demo.mp4)

![Make me a market: a settled game with the answer drawn across your five markets](docs/interview.png)

## Two ways to play

### 1. Make me a market (Claude is the trader)

The classic desk game. You get a question with a hidden answer: the number of primes below 1000, the digits of 100!, the height of the Qutub Minar, the sum of five dice someone just rolled. You quote a bid and an ask, good for up to 10 lots. The trader **knows the answer** and decides whether to buy from you, sell to you, or pass.

- **Claude plays the trader.** Each round it gets the secret value, your market, the history of trades and its own position, and answers in JSON: buy, sell or pass, a size, and one line in character. It trades harder when your quote is badly wrong, and now and then makes a small trade to disguise what it knows.
- **The market has to tighten.** The trader accepts at most 30% of your mid in round 1, down to 12% in round 5, so you cannot hide behind a wide quote.
- **Information arrives.** Fact questions reveal two hints; dice and card games reveal one die or card at a time, so you update like a Bayesian while the trader picks off stale quotes.
- **Settlement and debrief.** The answer is drawn across your five markets, your P&L is computed per round, and Claude writes a three-line debrief tied to specific rounds. Exact "desk numbers" (opening width, mid error, how often you moved your mid the right way after a fill) are computed by the page itself.

22 contracts: 11 maths and probability questions (all settlement values computed exactly in code), 8 world facts from standard references, and 3 random dice and card games drawn fresh each deal.

### 2. The pit (60 seconds against order flow)

![The pit after a session: your quote band, your fills, and where the value really was](docs/pit-results.png)

A real-time market-making simulation in the Glosten–Milgrom tradition. Every 250 ms a trader may arrive:

- **The value is hidden.** It starts at 100, diffuses (σ = 0.04 per tick) and jumps by 0.8 to 1.6 on news (1.2% chance per tick). You never see it until the bell.
- **Noise traders** buy or sell 1 to 3 lots at random, but only if your half-spread is below their (exponentially distributed) tolerance, so wide markets lose flow.
- **Informed traders** know the value and trade only when your quote is wrong, with size that grows with their edge, up to 5 lots.

You steer your mid and width with the keyboard or buttons and watch your fills land as tickets. At the end the true value is drawn over your quote band, and your P&L is **split exactly** into three parts:

| Component | Definition (s = +1 when you buy, m = your mid, p = fill price) |
|---|---|
| Spread capture | Σ s·q·(m − p): what you earned for quoting around your own mid |
| Adverse selection | Σ s·q·(V_t − m): what you lost because your mid was wrong when you traded |
| Inventory | Σ inv_t·(V_{t+1} − V_t): what the value did to the position you held |

The three always add up to your mark-to-true-value P&L (checked to 1e-13 in `sim/calibrate.js`).

You are compared against a **house bot on the identical order flow**. It learns the value from flow (each lot nudges its estimate; a 4 or 5 lot clip can only be informed, so it jumps to the value implied by the clip size), skews for inventory and widens after one-sided flow, in the spirit of Avellaneda–Stoikov (2008). The results show how many seconds you and the bot each took to move halfway to each news jump.

## Calibration

The pit's parameters were tuned so that skill matters. From `node sim/calibrate.js 3000` (3000 seeded sessions):

| Strategy | Mean P&L | Win rate | Spread | Adverse | Inventory |
|---|---:|---:|---:|---:|---:|
| Static quote 100 ± 0.20 | −8.3 | 47% | +29.2 | −37.6 | +0.1 |
| Static quote 100 ± 0.50 | −3.1 | 53% | +34.5 | −37.7 | +0.1 |
| Flow follower (naive) | −7.5 | 50% | +29.9 | −37.5 | 0.0 |
| **House bot** | **+6.7** | **75%** | +32.6 | −25.7 | −0.2 |
| Oracle that sees the value, ± 0.10 | +15.0 | 77% | +15.2 | 0.0 | −0.2 |

A quote that never moves gets picked off; learning from flow is what turns a loss into a profit.

## How Claude is used

- **As the counterparty.** In "Make me a market" Claude is the informed trader. The page sends the secret value, the precomputed edge on each side of your quote, the round, the hints you have seen and the trade history, and gets back a validated JSON decision. If a reply is malformed, slow (over 20 s) or would leak the answer, the page falls back to a rule-based trader for that round.
- **As the coach.** After both modes, Claude reads the exact numbers of your session (per-round markets, P&L attribution, reaction times to jumps, comparison with the bot) and writes a short, specific debrief.
- **Offline fallback.** Outside claude.ai (for example when you open `index.html` from this repo) a rule-based trader and computed desk notes take over, so everything still works.

Claude is called through the artifact runtime's `sample` capability, so the page needs no API key and no server.

## Run it

Open `index.html` in a browser. No build step and no dependencies: `engine.js` holds all the game logic (seeded RNG, contracts, trader, pit simulation, attribution, house bot) and loads in both the browser and Node.

```bash
node sim/calibrate.js 3000   # reproduce the calibration table
```

## Files

```
index.html          the app: both modes, charts, Claude integration
engine.js           pure game logic shared by the page and the simulator
sim/calibrate.js    runs reference strategies over seeded sessions
sim/results.txt     the output used for the table above
docs/               screenshots and the demo video
```

## How it was built

Built entirely with Claude in a claude.ai session: Claude chose the idea, verified every maths settlement value in Python, wrote the simulation and calibrated it in Node, built and tested the page in a headless browser at desktop and phone widths, and published it as a Claude artifact.

MIT licensed.
