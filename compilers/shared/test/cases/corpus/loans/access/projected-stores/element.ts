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
export function run(): int32 {
    let hs: Guard<int32>[] = [new Guard<int32>(0)];
    hs[0].value = hs[0].value + 1;
    return hs[0].value;
}
