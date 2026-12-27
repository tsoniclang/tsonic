function note(): void {}
function see(n: int32): void {}
function f(w: int32 | null): void { let v = w; if (v === null) { try { v = 1; } finally { note(); } see(v); } }
export function main(): void {}