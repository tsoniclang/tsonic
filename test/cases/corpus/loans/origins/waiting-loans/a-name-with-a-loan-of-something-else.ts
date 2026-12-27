class P { a: int32; constructor() { this.a = 1; } }
class View { n: borrow<int32>; constructor(n: int32) { this.n = n; } }
function both(p: mut<P>, v: View): void { p.a = v.n; }
export function run(p: mut<P>, q: P): void { const v = new View(q.a); const w: borrow<View> = v; both(p, w); }