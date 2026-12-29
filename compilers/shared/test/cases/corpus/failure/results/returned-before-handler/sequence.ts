function* steps(): Sequence<int32> { try { yield 1; yield 2; } finally { throw new Error("close"); } }
function f(n: int32): string { try { for (const x of steps()) { return "a"; } } catch { return `b${n}`; } return "c"; }
export function run(): string { return f(3); }