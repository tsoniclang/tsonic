function stop(): never { throw new Error("a"); }
function two(a: int32, b: int32): int32 { return a; }
function f(): int32 { try { return two(stop(), 1); } catch (e) { } }
export function main(): void {}