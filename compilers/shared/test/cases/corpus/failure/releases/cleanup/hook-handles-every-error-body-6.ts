function bad(): void { throw new Error("a"); }
class Q { v: int32; constructor(v: int32) { this.v = v; } @drop end(this: mut<Q>): void { bad(); } }
function f(): void { const d = new Q(1); }
export function main(): void {}