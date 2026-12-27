async function none(): Task<void> { }
async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
type A = { a: int32 };
function probe<T, U extends ImplicitlyCopyable>(xs: mut<T[]>, x: U, y: U): int32 { try { xs.clear(); return 0; } catch (e) { let p = x; let old = (): void => { p = y; }; if (has<A>(p)) { old(); return 1; } return 2; } }
export function run(): int32 { let a: Task<void>[] = [start()]; const v: A = { a: 1 }; return probe(a, v, v); }