import { operators } from "lang:arithmetic";

interface Pointer<T> {
    [operators.deref](): borrow<T, this>;
    [operators.derefMut](this: mut<this>): mut<T, this>;
}

class Held {
    content: int32;
    constructor(content: int32) {
        this.content = content;
    }
    [operators.deref](this: Held): borrow<int32, this> {
        return this.content;
    }
    [operators.derefMut](this: mut<Held>): mut<int32, this> {
        return this.content;
    }
}

function add<T extends Pointer<int32>>(item: mut<T>): int32 {
    item.value += 2;
    return item.value;
}

export function run(): int32 {
    let held = new Held(5);
    return add(held);
}
