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
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
    static [operators.add](a: C, b: C): C {
        return new C(a.n + b.n);
    }
}
export function run(): int32 {
    let h = new Guard<C>(new C(2));
    h.value += h.value;
    return h.value.n;
}
