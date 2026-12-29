function stop(): void { throw new Error("x"); }
function f<T>(x: T): int32 { try { if (has<{ v: int32 }>(x)) { stop(); } return 1; } catch (e) { return 2; } }
export function run(): int32 { return f({ v: 1 }) * 10 + f(1); }