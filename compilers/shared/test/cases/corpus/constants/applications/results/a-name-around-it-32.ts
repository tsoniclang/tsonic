function size(): uint32 { return 32; }
const k: uint32 = size();
function f(x: int32[32]): int32 { const at: uint32 = k; const h: (v: int32[32]) => int32 = v => { const g: (w: int32[32]) => int32 = w => w[at]; return g(v); }; return h(x); }
const j = f(new int32[32]());
export function run(): int32 { return j; }