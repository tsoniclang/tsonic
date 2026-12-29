const flag = true;
const out = compute();
function compute(): int32 { if (flag) return 33; }
export function f(): int32 { return out; }