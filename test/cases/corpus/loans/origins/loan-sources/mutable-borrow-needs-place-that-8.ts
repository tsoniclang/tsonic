class P { v: int32; constructor(v: int32) { this.v = v; } }
class H { p: P; constructor(p: owned<P>) { this.p = move(p); } }
function f(h: H): void { let a: mut<int32> = h.p.v; }
export function main(): void {}