const out = compute();
const bad = boom();
function boom(): int32 { throw new Error("x"); }
function compute(): int32 { return bad; }
export function f(): int32 { return out; }