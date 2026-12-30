class Guard<T> {
    item: T;
    writes: int32;
    constructor(item: owned<T>) { this.item = move(item); this.writes = 0; }
    [operators.deref](this: Guard<T>): borrow<T, this> { return this.item; }
    [operators.derefMut](this: mut<Guard<T>>): mut<T, this> { this.writes += 1; return this.item; }
}
function read(h: Guard<int32>): borrow<int32, h> { return h.item; }
function check(): int32 { let h = new Guard<int32>(1); const n = read(h); h.value = 4; return n; }
