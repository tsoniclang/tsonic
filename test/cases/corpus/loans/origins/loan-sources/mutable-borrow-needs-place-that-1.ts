class P { v: int32; constructor(v: int32) { this.v = v; } }
function f(p: mut<P>): void { let a: mut<int32> = p.v; a = 3; }
export function main(): void {}