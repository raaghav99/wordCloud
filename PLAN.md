# Depth Arcade: continuous game improvement plan (updated 2026-12-15)

Goal: a polished arcade that is enjoyable on phones AND laptops, improved one game at a time. Each game has its own backlog, preview, tests, regression suite and iteration record. Production is never touched without explicit human approval.

## Five-stage loop (per game)
1. Brainstorm + online research (mobile/laptop, controls, readability, replayability; ideas recorded with benefit, complexity, risk).
2. Decide + plan (prioritised tasks, acceptance criteria, mobile/laptop checks, test plan; same preview vs new preview).
3. Implement (scoped to that game, tests alongside).
4. Preview deploy + automated tests (check failures/skips/flakes; confirm tests ran against the preview build).
5. AI review + manual playtest + bug triage; every fixed reproducible bug gets a regression test. Decision: promote after review / continue / new preview / abandon. Then feed back into 1.

Preview rules: keep iterating in the same preview for the same idea; a new preview number only for a genuinely different direction. Test policy: see IMPROVEMENT_LOG.md (scoped tests per iteration, full regression every 10).

## Workstreams
- Dodge Fight (in progress): simplify visuals, Brawl-like clarity; player/enemy/projectile/safe space readable at a glance; responsive dodge; show what caused a hit; clear on small phones. Priority: clarity > controls > bugs > polish. Key question: can a new player see the hazards and enjoy dodging without confusion?
- Brawl: already good; add targeted improvements (modes, mechanics, QoL, balance, replayability) without damaging what works.
- Carrom Board: protect the strong UI and polish it; investigate 5- and 8-player formats (turn rotation, scoring, board/rule changes) and separate "mathematically possible" from "implementable" from "fun"; no implementation before rules and UX are worked out; bugs + regression tests.
- New games: small, fun, phone+laptop, simple prototype first. Directions chosen by the owner: fast arcade action, casual strategy, and one fully original design; target 6-8 player multiplayer (owner already has Ludo and Tambola). Prototype single-player vs AI first, built so it can grow into 6-8 player online (reuse mp.js relay).

## Multi-agent setup (owner's choice)
One agent/session per workstream (Dodge Fight, Brawl, Carrom, New games), each on its own branch and own iteration record, with an orchestrator that keeps the plan, rotates priorities and gathers results. All four workstreams have EQUAL priority (owner's instruction); give each the same attention and iteration cadence. Nothing is promoted to production by any agent.

## Iteration record template (copy per iteration into the game's log)
Game / preview / date / experiment; 1 research (problem, ideas, online research, benefit); 2 decision (selected, deferred, acceptance criteria, mobile checks, laptop checks, test plan); 3 implementation (changes, tests, limitations); 4 preview + automated tests (URL, status, tests run, results, failures/skips); 5 QA (AI review, manual playtest, bugs, fixes, regression tests, risks); Decision (promote after review / continue / separate preview / abandon); Next loop (learned, research next).

## Definition of done
Researched, implemented against acceptance criteria, deployed to the right preview, automated-tested, AI-reviewed, manually played, fixed with regression coverage, then explicitly approved for promotion or deliberately kept in preview.
