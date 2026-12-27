type A = { n: int32, tag: int32 };
type B = { n: int32 };
class Gate {
    item: borrow<A | B, x>;
    constructor(x: A | B) { this.item = x; }
}
export function run(n: int32, left: boolean): int32 {
    const a: A | B = { n: n, tag: 1 };
    const b: A | B = { n: n + 1 };
    const first = new Gate(a);
    const second = new Gate(b);
    const chosen: borrow<Gate> = left ? first : second;
    return chosen.item.n;
}