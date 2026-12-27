type M = { x: int32 } | { y: int32 } | null;
function pick(n: int32): M { if (n === 0) return { x: 1 }; if (n === 1) return { y: 2 }; return null; }
export function run(n: int32): int32 { const m = pick(n); switch (m) { case is<{ x: int32 }>: return m.x; case is<{ y: int32 }>: return m.y; case null: return 0; } }