class Price implements Multiply<int32, Price>, Multiply<Price, int32> {
    cents: int32;
    constructor(cents: int32) { this.cents = cents; }
    static [operators.multiply](p: Price, n: int32): Price { return new Price(p.cents * n); }
    static [operators.multiply](n: int32, p: Price): Price { return p * n; }
    static [operators.multiply](p: Price, q: Price): int32 { return p.cents * q.cents; }
}
function product<L extends Multiply<R, Out>, R, Out>(a: L, b: R): Out { return a * b; }
function again<T extends Multiply<U,V>, U, V>(a: T, b: U): V { return product(a, b); }
export function run(): int32 { return again(new Price(3), 4).cents; }
