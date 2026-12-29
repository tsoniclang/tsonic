import { UnsafeCell, enclose, access, inspect } from "lang:cell";
import { unsafe } from "lang:unsafe";

class Trace {
    digits: UnsafeCell<int32>;
    constructor() { this.digits = enclose<int32>(0); }
    add(n: int32): void {
        let code: mut<int32> = unsafe(() => access(this.digits));
        code = code * 10 + n;
    }
    value(): int32 { return unsafe(() => inspect(this.digits)); }
}

import { Clone } from "lang:capabilities";
import { operators } from "lang:arithmetic";
import { drop } from "lang:classes";

class Item implements Clone {
    trace: borrow<Trace, trace>;
    fail: int32;
    id: int32;
    constructor(trace: Trace, fail: int32, id: int32) {
        this.trace = trace;
        this.fail = fail;
        this.id = id;
    }
    [operators.clone](this: Item): origins<Item, this> {
        const before = this.trace.value();
        const id: int32 = before === 0 ? 1 : before === 1 ? 2 : 3;
        this.trace.add(id);
        if (this.fail === id) throw new Error("copy");
        return new Item(this.trace, this.fail, id);
    }
    @drop close(this: mut<Item>): void { this.trace.add(this.id + 4); }
}

function grow(trace: Trace, fail: int32, count: uint32): void {
    const seed = new Item(trace, fail, 0);
    let values: Item[] = [];
    try { values.resize(count, seed); }
    catch (error) { trace.add(8); }
    trace.add(int32(values.len()));
}

export function run(fail: int32, count: uint32): int32 {
    const trace = new Trace();
    grow(trace, fail, count);
    return trace.value();
}
