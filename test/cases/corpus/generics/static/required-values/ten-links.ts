function twice(n: int32): int32 { return n * 2; }
function length<N extends comptime<uint32>>(): uint32 { return N; }
const a = twice(1);
const b = a + 1;
const c = b + 1;
const d = c + 1;
const e = d + 1;
const f = e + 1;
const g = f + 1;
const h = g + 1;
const i = h + 1;
const j = i + 1;

export function count(): uint32 { return length<j>(); }
export function add(n: int32): int32 { return j + n; }