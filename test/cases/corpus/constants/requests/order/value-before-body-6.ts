const flag = out === 33;
const out = compute();
function compute(): int32 { if (flag) return 33; return 1; }
export function f(): int32 { return out; }