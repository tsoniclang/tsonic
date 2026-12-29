function note(): void {}
function see(n: int32): void {}
function f(w: int32 | null): void { let v = w; if (v !== null) { try { note(); v = null; } catch (e) { see(v); } } }
export function main(): void {}