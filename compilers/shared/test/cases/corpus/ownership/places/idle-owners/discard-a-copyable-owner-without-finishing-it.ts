class Item implements Clone {
    n: int32;
    constructor(n: int32) { this.n = n; }
}
function dropCopy<T extends Clone>(x: owned<T>): T { return x.clone(); }
export function run(n: int32): int32 {
    let item = new Item(n);
    const saved = dropCopy(item.clone());
    item.n += 1;
    return saved.n * 10 + item.n;
}