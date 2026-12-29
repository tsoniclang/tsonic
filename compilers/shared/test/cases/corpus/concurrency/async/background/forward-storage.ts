async function fail(): Task<void> { throw new Error("forwarded failure"); }
function pass(): Task<void> { const pending = fail(); return move(pending); }
export function main(): void { pass(); }