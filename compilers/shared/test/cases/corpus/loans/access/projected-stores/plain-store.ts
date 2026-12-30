class Guard<T> {
    item: T;
    writes: int32;
    constructor(item: owned<T>) {
        this.item = move(item);
        this.writes = 0;
    }
    [operators.deref](this: Guard<T>): borrow<T, this> {
        if (this.writes >= 0) {
            throw new Error("unexpected read");
        }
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
function key(c: mut<Counter>): uint32 {
    c.n += 1;
    return 0;
}
export function run(): int32 {
    let c = new Counter();
    let h = new Guard<int32[][]>([[1]]);
    h.value[0][key(c)] = side(c);
    const n = h.writes * 100 + c.n * 10 + h.item[0][0];
    try {
        h.value[1][key(c)] = side(c);
    } catch (e) {}
    return n * 100 + h.writes * 10 + c.n;
}
