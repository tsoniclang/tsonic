class P { v: int32; constructor(v: int32) { this.v = v; } }
function f(): void { let a: mut<P> = new P(1); }
export function main(): void {}