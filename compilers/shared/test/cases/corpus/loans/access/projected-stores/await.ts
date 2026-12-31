class Guard<T> {
    item: T;
    writes: int32;
    constructor(item: owned<T>) { this.item = move(item); this.writes = 0; }
    [operators.deref](this: Guard<T>): borrow<T, this> { return this.item; }
    [operators.derefMut](this: mut<Guard<T>>): mut<T, this> { this.writes += 1; return this.item; }
}
async function next(n: int32): Task<int32> { return n + 1; }
export async function run(): Task<int32> {
    let h = new Guard<int32>(3);
    h.value = await next(h.value);
    h.value += await next(h.value);
    return h.writes * 10 + h.value;
}
