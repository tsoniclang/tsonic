function f(b: boolean) { try { if (b) return "a"; return 2; } finally { return; } }
export function run(b: boolean): int32 { f(b); return 1; }