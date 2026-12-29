class Price implements Multiply<int32, Price>, Multiply<Price, int32> {
    cents: int32;
    constructor(cents: int32) { this.cents = cents; }
    static [operators.multiply](p: Price, n: int32): Price { return new Price(p.cents * n); }
    static [operators.multiply](n: int32, p: Price): Price { return p * n; }
    static [operators.multiply](p: Price, q: Price): int32 { return p.cents * q.cents; }
}
function product<L extends Multiply<R, Out>, R, Out>(a: L, b: R): Out { return a * b; }
export function run(): int32 {
    const a = new Price(3);
    const b = product(a, 4);
    const c = product(2, a);
    return product(b, c);
}
