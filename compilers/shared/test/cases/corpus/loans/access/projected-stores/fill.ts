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
class C {
    v: int32 | null;
    constructor() {
        this.v = null;
    }
}
export function run(): int32 {
    let h = new Guard<C>(new C());
    h.value.v ??= 3;
    h.value.v ??= 5;
    return h.writes * 10 + (h.value.v ?? 0);
}
