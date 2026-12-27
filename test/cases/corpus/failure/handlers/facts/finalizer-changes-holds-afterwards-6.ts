function note(): void {}
function see(n: int32): void {}
class O { v: int32 | null; constructor() { this.v = null; } }
function put(o: mut<O>): void {}
function f(o: mut<O>): void { o.v = 1; try { note(); } finally { put(o); } see(o.v); }
export function main(): void {}