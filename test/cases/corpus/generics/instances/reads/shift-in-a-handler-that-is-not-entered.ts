async function none(): Task<void> { }
async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
function f<T, N extends comptime<uint32>>(x: mut<T[]>, v: int32): int32 { try { x.clear(); return 0; } catch (e) { return v << N; } }
export function run(): int32 { let a: int32[] = [1]; return f<int32, 32>(a, 1); }