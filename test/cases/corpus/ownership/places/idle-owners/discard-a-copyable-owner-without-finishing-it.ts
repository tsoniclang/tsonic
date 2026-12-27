class Item implements Copyable {
    n: int32;
    constructor(n: int32) { this.n = n; }
}
function dropCopy<T extends Copyable>(x: owned<T>): T { return copy(x); }
export function run(n: int32): int32 {
    let item = new Item(n);
    const saved = dropCopy(copy(item));
    item.n += 1;
    return saved.n * 10 + item.n;
}