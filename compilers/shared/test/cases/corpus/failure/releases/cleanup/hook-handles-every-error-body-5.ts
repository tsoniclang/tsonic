class Q { v: int32; constructor(v: int32) { this.v = v; } @drop end(this: mut<Q>): void { while (true) { try { try { throw new Error("x"); } finally { throw new Error("y"); } } catch (e) { break; } } } }
function f(): void { const d = new Q(1); }
export function main(): void {}