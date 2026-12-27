type U = { kind: string, x: int32 } | { kind: string, x: string };
function pick(b: boolean): U { if (b) return { kind: "n", x: 5 }; return { x: "a", kind: "s" }; }
export function run(b: boolean): int32 { const u = pick(b); return is<{ kind: string, x: int32 }>(u) ? 1 : 2; }