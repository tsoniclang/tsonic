class A { n: int32; constructor(n: int32) { this.n = n; } }
class B { items: A[]; constructor() { this.items = [new A(1), new A(2)]; } }
function* g(b: owned<B>): Sequence<int32> { for (const a of b.items) { yield 0; yield a.n; } }
export function run(): int32 { let all: int32 = 0; for (const n of g(new B())) all = all * 10 + n; return all; }