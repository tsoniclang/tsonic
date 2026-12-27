class Q { v: int32; constructor(v: int32) { this.v = v; } @drop end(this: mut<Q>): void { while (true) { try { throw new Error("x"); } finally { break; } } } }
function f(): void { const d = new Q(1); }
export function main(): void {}