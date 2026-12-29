class C { n: int32; constructor() { this.n = 1; } add(this: mut<C>, k: int32): void { this.n += k; this.n += k; } }
export function run(): int32 { let c = new C(); c.add(c.n); return c.n; }