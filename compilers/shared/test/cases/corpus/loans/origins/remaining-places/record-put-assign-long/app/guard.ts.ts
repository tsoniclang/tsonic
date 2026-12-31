import { UnsafeCell, enclose, access, inspect } from "lang:cell";
import { unsafe } from "lang:unsafe";
import { operators } from "lang:arithmetic";

export class View {
    n: borrow<int32, n>;
    constructor(n: int32) { this.n = n; }
}

export class Mutex<T> {
    readonly data: UnsafeCell<T>;
    constructor(item: owned<T>) { this.data = enclose(move(item)); }
    lock(): origins<Guard<T>, this> { return new Guard<T>(this); }
}

export class Guard<T> {
    private readonly gate: borrow<Mutex<T>, source>;
    constructor(source: Mutex<T>) { this.gate = source; }
    [operators.deref](): borrow<T, this> { return unsafe(() => inspect(this.gate.data)); }
    [operators.derefMut](this: mut<Guard<T>>): mut<T, this> { return unsafe(() => access(this.gate.data)); }
}
