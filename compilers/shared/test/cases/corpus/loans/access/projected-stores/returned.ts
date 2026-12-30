class Guard<T> {
    item: T;
    writes: int32;
    constructor(item: owned<T>) {
        this.item = move(item);
        this.writes = 0;
    }
    [operators.deref](this: Guard<T>): borrow<T, this> {
        return this.item;
    }
    [operators.derefMut](this: mut<Guard<T>>): mut<T, this> {
        this.writes += 1;
        return this.item;
    }
}
function get(x: mut<Guard<int32>>): mut<Guard<int32>, x> {
    return x;
}
export function run(): int32 {
    let h = new Guard<int32>(1);
    get(h).value += 3;
    return h.value;
}
