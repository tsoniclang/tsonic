function see(n: int32): void {}
function f(w: int32 | null): void { let v = w; v = 3; v = null; see(v); }
export function main(): void {}