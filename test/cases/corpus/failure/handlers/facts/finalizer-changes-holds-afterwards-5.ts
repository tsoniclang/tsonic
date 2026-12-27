function note(): void {}
function see(n: int32): void {}
class O { v: int32 | null; constructor() { this.v = null; } }
function f(w: int32 | null, o: mut<O>): void { let v = w; try { note(); v = 3; } finally { v = o.v; } see(v); }
export function main(): void {}