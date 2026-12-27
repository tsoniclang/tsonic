function stop(): never { throw new Error("stop"); }
function f<T extends ImplicitlyCopyable>(x: mut<T | null>, v: T): int32 { const old = replace(x, x === null ? stop() : null); if (x !== null) return 2; const none = replace(x, x === null ? v : null); return old !== null && none === null && x !== null ? 1 : 3; }
export function run(): int32 { let x: int32 | null = 5; return f<int32>(x, 7); }