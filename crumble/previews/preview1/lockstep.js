// Pure lockstep layer for future online play (no DOM, no network, no three.js): an input log + the sim + seeded bots + state hashes.
// A transport (mp.js relay) only has to carry the small messages below; every client then computes the identical match.
//   {t:'start', seed, players, humans:[ids], delay}   host -> all, once
//   {t:'inp', tick, id, h}                            each human, every tick (heading 0..5, or null = keep)
//   {t:'hash', tick, h}                               every HASH_EVERY ticks, to detect desync
import { createGame, step, hash, mulberry32 } from './sim.js';
import { botHeading } from './ai.js';
export const HASH_EVERY = 10, BOT_MISTAKE = 0.07;

export function createLockstep({ players, humans = [0], seed = 1, delay = 1 }) {
  const state = createGame({ players });
  const rnd = mulberry32(seed >>> 0);          // consumed only by bots, in player-id order, once per tick: identical on every client
  const log = new Map();                        // tick -> Map(id -> heading|null)
  const hashes = new Map();                     // tick -> hash computed locally
  const remote = new Map();                     // tick -> hash received from a peer (compared on arrival or when we reach the tick)
  const H = new Set(humans);
  let desync = null;
  const slot = t => { let m = log.get(t); if (!m) log.set(t, m = new Map()); return m; };
  const api = {
    state, log, get desync() { return desync; }, get tick() { return state.tick; },
    // heading typed on this client now; it takes effect `delay` ticks later (so peers have time to receive it)
    localInput(id, heading) { const tick = state.tick + delay; api.receive({ t: 'inp', tick, id, h: heading }); return { t: 'inp', tick, id, h: heading }; },
    receive(msg) {
      if (msg.t === 'inp') { if (H.has(msg.id) && msg.tick >= state.tick) { const m = slot(msg.tick); if (!m.has(msg.id)) m.set(msg.id, msg.h); } }
      else if (msg.t === 'hash') { remote.set(msg.tick, msg.h); if (hashes.has(msg.tick) && hashes.get(msg.tick) !== msg.h && !desync) desync = { tick: msg.tick, local: hashes.get(msg.tick), remote: msg.h }; }
    },
    // every living human has an input (even "keep heading" = null) for the tick we are about to compute
    canAdvance() { if (state.over) return false; const m = log.get(state.tick); return state.players.every(p => !H.has(p.id) || !p.alive || (m && m.has(p.id))); },
    missing() { const m = log.get(state.tick); return state.players.filter(p => H.has(p.id) && p.alive && !(m && m.has(p.id))).map(p => p.id); },
    // compute one tick. force=true treats missing humans as "keep heading" (use after a timeout so a lagging peer cannot freeze the room)
    advance(force = false) {
      if (state.over || (!force && !api.canAdvance())) return null;
      const m = log.get(state.tick) || new Map();
      const inputs = state.players.map(p => !p.alive ? null : H.has(p.id) ? (m.has(p.id) ? m.get(p.id) : null) : botHeading(state, p.id, rnd, BOT_MISTAKE));
      step(state, inputs); log.delete(state.tick - 1);
      let out = null;
      if (state.tick % HASH_EVERY === 0 || state.over) {
        const h = hash(state); hashes.set(state.tick, h); out = { t: 'hash', tick: state.tick, h };
        if (remote.has(state.tick) && remote.get(state.tick) !== h && !desync) desync = { tick: state.tick, local: h, remote: remote.get(state.tick) };
      }
      return out;     // a hash message to broadcast, or null
    },
  };
  return api;
}

// Rebuild a running match for a late joiner / reconnect from the start message and the full input history {tick: {id: heading}}.
export function replay(start, history, upTo) {
  const ls = createLockstep(start);
  while (!ls.state.over && ls.tick < upTo) {
    const h = history[ls.tick] || {};
    for (const [id, hd] of Object.entries(h)) ls.receive({ t: 'inp', tick: ls.tick, id: +id, h: hd });
    ls.advance(true);
  }
  return ls;
}
