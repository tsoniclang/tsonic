class Q { v: int32; constructor(v: int32) { this.v = v; } @drop end(this: mut<Q>): void { try { this.v = 6 / 2; } catch (e) { throw move(e); } } }
function f(): void { const d = new Q(1); }
export function main(): void {}