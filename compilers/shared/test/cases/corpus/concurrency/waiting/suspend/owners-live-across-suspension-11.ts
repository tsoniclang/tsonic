async function pau(): Task<int32> { return 1; }
async function f(q: boolean): Task<int32> { return use2((): int32 => 1, await pau()); }
function use2(k: () => int32, n: int32): int32 { return k() + n; }
export function main(): void {}