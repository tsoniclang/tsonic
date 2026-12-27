function note(): void {}
function see(n: int32): void {}
function f(w: int32 | null): void { let v = w; if (v !== null) { try { try { v = null; } finally { v = 2; } } finally { note(); } see(v); } }
export function main(): void {}