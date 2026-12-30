class Guard<T> {
    item: T;
    writes: int32;
    constructor(item: owned<T>) { this.item = move(item); this.writes = 0; }
    [operators.deref](this: Guard<T>): borrow<T, this> { return this.item; }
    [operators.derefMut](this: mut<Guard<T>>): mut<T, this> { this.writes += 1; return this.item; }
}
class Box {
    b: Guard<int32>[];
    constructor() { this.b = [new Guard<int32>(5)]; }
}
export function run(): int32 {
    let a = new Guard<Box>(new Box());
    a.value.b[0].value = a.value.b[0].value + 1;
    a.value.b[0].value += a.value.b[0].value;
    return a.writes * 100 + a.value.b[0].writes * 10 + a.value.b[0].value;
}
