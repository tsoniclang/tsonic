class Q { x: int32; constructor(x: int32) { this.x = x; } }
function f(a: Q, b: mut<Q>): void {}
export function g(): void { let q = new Q(1); f(q, q); }