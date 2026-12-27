class Result { @drop end(this: mut<Result>): void {} }
async function make(): Task<Result> { throw new Error("forwarded failure"); }
function pass(): Task<Result> { const pending = make(); return move(pending); }
export function main(): void { pass(); }