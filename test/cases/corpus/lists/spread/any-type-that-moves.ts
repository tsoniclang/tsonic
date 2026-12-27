class A { n: int32; constructor(n: int32) { this.n = n; } }
function both<T>(a: owned<T[]>, b: owned<T[]>): origins<T[], a | b> { return [...move(a), ...move(b)]; }
export function run(): int32 { const l = both([new A(1)], [new A(2)]); return l[0].n * 10 + l[1].n; }