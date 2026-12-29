class Value {
    n: int32;
    constructor(n: int32) { this.n = n; }
    add(this: mut<Value>, n: int32): void { this.n += n; }
}
class Holder {
    inner: Value;
    constructor(n: int32) { this.inner = new Value(n); }
    [operators.deref](this: Holder): borrow<Value, this> { return this.inner; }
    [operators.derefMut](this: mut<Holder>): mut<Value, this> { return this.inner; }
}
export function run(n: int32): int32 {
    let box = new Holder(n);
    box.value.add(7);
    return box.value.n;
}
