function* steps(): Sequence<int32> { try { yield 1; yield 2; } finally { throw new Error("close"); } }
function bad(): void { for (const x of steps()) { break; } }
export function run(n: int32): int32 { try { bad(); } catch { return n + 1; } return n; }