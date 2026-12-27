class View implements ImplicitlyCopyable {
    n: borrow<int32, value>;
    constructor(value: int32) { this.n = value; }
}
class Holder {
    x: borrow<View | null, v>;
    constructor(v: View) { this.x = v; }
}
export function run(n: int32, side: boolean): int32 {
    const row = new View(n);
    const left = new Holder(row);
    const right = new Holder(row);
    const p: borrow<Holder> = side ? left : right;
    const x: borrow<View | null> = p.x;
    return x === null ? -1 : x.n;
}