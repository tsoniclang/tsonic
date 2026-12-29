function note(): void {}
function see(n: int32): void {}
function f(w: int32 | null): void { let v = w; try { if (v === null) return; note(); } finally { v = 3; } see(v); }
export function main(): void {}