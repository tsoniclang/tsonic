const out = compute();
const n: uint32 = two();
function two(): uint32 { return 2; }
function compute(): uint8 { let x: uint8 = 1; x <<= n; return x; }
export function f(): uint8 { return out; }