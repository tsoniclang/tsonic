class Guard<T> {
    item: T;
    writes: int32;
    constructor(item: owned<T>) { this.item = move(item); this.writes = 0; }
    [operators.deref](this: Guard<T>): borrow<T, this> { return this.item; }
    [operators.derefMut](this: mut<Guard<T>>): mut<T, this> { this.writes += 1; return this.item; }
}
export function run(): int32 {
    let h = new Guard<string>("a");
    h.value += h.value;
    return h.value === "aa" ? h.writes : 0;
}
