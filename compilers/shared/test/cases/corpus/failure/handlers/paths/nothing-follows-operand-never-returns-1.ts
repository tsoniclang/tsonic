function stop(): never { throw new Error("a"); }
function two(a: int32, b: int32): int32 { return a; }
function f(): int32 { two(stop(), 1); }
export function main(): void {}