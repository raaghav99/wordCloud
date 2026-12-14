// Stand-in for the Workers runtime module 'cloudflare:workers', so server/room.js runs in plain Node.
// Only used by tests/mp-server.test.mjs (through fixtures/cf-loader.mjs).
export class DurableObject {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; }
}
