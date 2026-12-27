function* steps(): Sequence<int32> { try { yield 1; yield 2; } finally { throw new Error("close"); } }
function bad(): void { for (const x of steps()) { break; } }
function f(): void { try { bad(); } finally { throw new Error("again"); } }
export function run(n: int32): int32 { let k: int32 = n; try { try { f(); } finally { k += 10; } } catch (e) { return e.message === "again" ? k + 1 : k + 2; } return k; }