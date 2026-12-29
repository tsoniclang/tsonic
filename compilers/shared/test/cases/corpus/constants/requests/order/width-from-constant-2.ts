const out = compute();
const n: uint32 = nine();
function nine(): uint32 { return 9; }
function compute(): uint8 { let x: uint8 = 1; x <<= n; return x; }
export function f(): uint8 { return out; }