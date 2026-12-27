function g(step: (x: int32) => int32): int32 { return step(4); }
function g(step: (x: boolean) => int32): int32 { return 0; }
export function f(): int32 { const base: int32 = 3; return g(x => { const y = base; return x; }) + g(x => base + x); }