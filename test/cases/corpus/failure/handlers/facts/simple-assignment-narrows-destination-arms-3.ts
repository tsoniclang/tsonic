function see(n: int32): void {}
function ask(): boolean { return true; }
function f(w: int32 | null): void { let v = w; while (ask()) { v = 3; see(v); } see(v); }
export function main(): void {}