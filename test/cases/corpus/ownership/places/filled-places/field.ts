class B { n: int32; constructor(n: int32) { this.n = n; } }
class C { x: B | null; constructor() { this.x = null; } n(this: mut<C>): int32 { this.x ??= new B(4); return this.x.n; } }
export function run(): int32 { let c = new C(); return c.n() + c.n(); }