async function fail(): Task<void> { throw new Error("forwarded failure"); }
function pass(): Task<void> { const pending = fail(); return move(pending); }
function again(): Task<void> { return pass(); }
export function main(): void { again(); }