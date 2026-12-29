class N<T extends Ordered = A> { n: int32; constructor() { this.n = 1; } }
interface Ordered { rank(): int32; }
class A implements Ordered { constructor() {} rank(): int32 { return 2; } }
class Top { n: N; constructor() { this.n = new N(); } }
export function run(): int32 { return new Top().n.n; }