function g(a: int32, step: (x: int32) => int32): int32 { return step(a); }
function g(a: boolean, step: (x: boolean) => boolean): int32 { return step(a) ? 7 : 8; }
export function f(): int32 { return g(3, x => x) * 10 + g(false, x => x); }