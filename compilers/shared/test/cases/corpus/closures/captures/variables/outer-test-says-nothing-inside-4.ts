function see(n: int32): void {}
function f(w: int32 | null): void { let v = w; if (v !== null) { let k = (): void => { v = null; }; see(v); } }
export function main(): void {}