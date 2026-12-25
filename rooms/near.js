// Where a new room should be: near its first player. Cloudflare has no rooms in India; Singapore is the closest. Only a wish, and only heard when a room is first made.
const SOUTH = new Set(['IN', 'PK', 'BD', 'LK', 'NP', 'BT', 'MV', 'SG', 'MY', 'ID', 'TH', 'VN', 'PH', 'MM', 'KH']);
export const near = q => { const c = q.cf || {}; return SOUTH.has(c.country) ? { locationHint: 'apac-se' } : c.continent === 'AS' ? { locationHint: 'apac' } : undefined; };
