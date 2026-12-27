class C { n: int32; constructor(n: int32) { this.n = n; } }
function both(a: mut<C>, b: mut<C>): void { a.n = b.n; }
export function run(): void { let p = { a: new C(1), b: new C(2) }; both(p.a, p.b); }