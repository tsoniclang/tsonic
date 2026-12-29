type U = { n: int32, a: int32 } | { n: int32, b: int32 } | { c: int32 } | null;
function f(x: U): int32 { switch (x) { case has<{ n: int32 }>: return x.n; case null: return 0; default: return x.c; } }
export function run(n: int32): int32 { if (n === 0) return f({ n: 1, a: 2 }); if (n === 1) return f({ b: 1, n: 3 }); if (n === 2) return f({ c: 4 }); return f(null); }