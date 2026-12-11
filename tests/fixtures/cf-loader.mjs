// Node module hook: resolves 'cloudflare:workers' to the local stub. Registered by tests/mp-server.test.mjs.
export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'cloudflare:workers') return { url: new URL('./cloudflare-workers.mjs', import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
}
