function see(n: int32): void {}
function f(w: int32 | null): void { let v = w; return; v = 3; see(v); }
export function main(): void {}