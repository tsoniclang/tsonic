class P { v: int32; constructor(v: int32) { this.v = v; } }
function f(): void { const p = new P(1); let a: mut<int32> = p.v; }
export function main(): void {}