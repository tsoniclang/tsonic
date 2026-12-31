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
class Counter {
    n: int32;
    constructor() {
        this.n = 0;
    }
}
function side(c: mut<Counter>): int32 {
    c.n += 1;
    return 9;
}
export function run(): int32 {
    let c = new Counter();
    let hs: Guard<int32>[] = [new Guard<int32>(0)];
    let h = new Guard<int32[]>([0]);
    try {
        hs[1].value = side(c);
    } catch (e) {}
    try {
        h.value[1] = side(c);
    } catch (e) {}
    try {
        hs[1].value += side(c);
    } catch (e) {}
    try {
        h.value[1] += side(c);
    } catch (e) {}
    return c.n + h.writes * 10;
}
