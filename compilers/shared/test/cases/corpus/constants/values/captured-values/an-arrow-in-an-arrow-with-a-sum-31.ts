function size(): uint32 { return 31; }
function f(x: int32): int32 { const a: uint32 = comptime(size()) + 0; const h: (v: int32) => int32 = v => { const g: (w: int32) => int32 = w => w << a; return g(v); }; return h(x); }
export function run(): int32 { return f(1); }