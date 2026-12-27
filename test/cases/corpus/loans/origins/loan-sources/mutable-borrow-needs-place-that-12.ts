class P { v: int32; constructor(v: int32) { this.v = v; } }
function f(q: boolean, p: P): void { let a = new P(1); let c: mut<P> = q ? a : p; }
export function main(): void {}