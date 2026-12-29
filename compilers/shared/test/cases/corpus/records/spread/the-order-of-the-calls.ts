function next(l: mut<int32[]>, n: int32): int32 { l.push(n); return n; }
function more(l: mut<int32[]>, n: int32): { s: int32 } { l.push(n); return { s: n }; }
export function run(): int32 { let l: int32[] = []; const r = { a: next(l, 1), ...more(l, 2), b: next(l, 3) }; return l[0] * 100 + l[1] * 10 + l[2]; }