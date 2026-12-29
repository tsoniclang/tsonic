interface Adds { add(this: mut<this>, k: int32): void; }
class C implements Adds { n: int32; constructor() { this.n = 1; } add(this: mut<C>, k: int32): void { this.n += k; this.n += k; } }
function use<T extends Adds>(a: mut<T>, k: int32): void { a.add(k); }
export function run(): int32 { let c = new C(); use(c, c.n); return c.n; }