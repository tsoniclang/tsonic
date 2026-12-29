class Price implements Multiply<int32, Price>, Multiply<Price, int32> {
    cents: int32;
    constructor(cents: int32) { this.cents = cents; }
    static [operators.multiply](p: Price, n: int32): Price { return new Price(p.cents * n); }
    static [operators.multiply](n: int32, p: Price): Price { return p * n; }
    static [operators.multiply](p: Price, q: Price): int32 { return p.cents * q.cents; }
}
function scale<T extends Multiply<int32,T>>(x: mut<T>, n: int32): void { x *= n; }
export function run(): int32 { let a = new Price(3); scale<Price>(a, 5); return a.cents; }
