function see(n: int32): void {}
class O { v: int32 | null; constructor() { this.v = null; } }
function put(o: mut<O>): void {}
function f(o: mut<O>): void { if (o.v !== null) { try { put(o); } catch (e) { see(o.v); } } }
export function main(): void {}