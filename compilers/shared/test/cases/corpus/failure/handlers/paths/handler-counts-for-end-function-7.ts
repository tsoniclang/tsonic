function stop(): never { throw new Error("a"); }
function two(a: int32, b: int32): int32 { return a; }
function f(): int32 { try { return two(1, stop()); } catch { return 1; } }
export function main(): void {}