function note(): void {}
class Q { v: int32; constructor(v: int32) { this.v = v; } @drop end(this: mut<Q>): void { try { note(); } catch (e) { throw move(e); } } }
function f(): void { const d = new Q(1); }
export function main(): void {}