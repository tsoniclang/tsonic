function note(): void {}
function see(n: int32): void {}
function f(w: int32 | null): void { let v = w; try { note(); v = 3; } finally { if (v !== null) { throw new Error("one"); } } see(v); }
export function main(): void {}