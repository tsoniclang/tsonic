class C implements Copyable { x: int32; constructor() { this.x = 1; } }
function f(a: C, b: mut<C>): void {}
export function g(): void { let c = new C(); f(c, c); }