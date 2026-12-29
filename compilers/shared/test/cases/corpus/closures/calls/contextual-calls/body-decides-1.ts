function g(step: (x: int32) => int32): int32 { return step(4); }
function g(step: (x: boolean) => boolean): int32 { return step(true) ? 1 : 2; }
export function f(): int32 { return g(x => x + 1) * 10 + g(x => !x); }