function* steps(): Sequence<int32> { try { yield 1; yield 2; } finally { throw new Error("close"); } }
function f(n: int32): int32 { const m = [n, 2]; while (true) { for (const x of steps()) { return m[0]; } break; } return 1; }
export function run(): int32 { try { return f(3); } catch { return 5; } }