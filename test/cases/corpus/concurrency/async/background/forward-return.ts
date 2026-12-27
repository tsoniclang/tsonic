async function fail(): Task<void> { throw new Error("forwarded failure"); }
function pass(): Task<void> { return fail(); }
export function main(): void { pass(); }