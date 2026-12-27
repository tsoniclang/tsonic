async function fail(): Task<void> { throw new Error("forwarded failure"); }
function pass(pending: owned<Task<void>>): Task<void> { return move(pending); }
export function main(): void { pass(fail()); }