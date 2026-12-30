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
function f<T extends Add & Copy>(g: mut<Guard<T>>, v: T): void {
    g.value += v;
}
export function run(): int32 {
    let h = new Guard<int32>(6);
    f(h, 5);
    return h.value;
}
