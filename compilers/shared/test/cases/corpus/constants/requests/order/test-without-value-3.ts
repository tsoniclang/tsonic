const out = compute();
const bad = boom();
function boom(): boolean { throw new Error("x"); }
function compute(): int32 { if (false && bad) return 1; return 2; }
export function f(): int32 { return out; }