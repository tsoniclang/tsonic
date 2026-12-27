function see(n: int32): void {}
function f(w: int32 | null): void { let v = w; try { v = 3; } catch (e) { v = null; } see(v); }
export function main(): void {}