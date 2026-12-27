class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(s: owned<Shared<P>>): void { const j = move((): Weak<P> => s.weak()); j(); }
export function main(): void {}