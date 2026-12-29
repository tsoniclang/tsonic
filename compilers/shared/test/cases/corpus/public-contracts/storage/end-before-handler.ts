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

import { allocate, put, end, free } from "lang:storage";
import { drop } from "lang:classes";
import { started } from "./boundary";

// The hook finishes normally. Releasing the suspended sequence runs its failing finalizer.
function* pending(): Sequence<int32> {
    try { yield 1; }
    finally { throw new Error("close"); }
}
class Item {
    trace: borrow<Trace, trace>;
    id: int32;
    constructor(trace: Trace, id: int32) { this.trace = trace; this.id = id; }
    @drop close(this: mut<Item>): void {
        this.trace.add(this.id);
        if (this.id === 2) { const items = started(pending()); }
    }
}
export function run(): int32 {
    const trace = new Trace();
    let b = allocate<Item>(2);
    unsafe(() => put(b, 0, new Item(trace, 1)));
    unsafe(() => put(b, 1, new Item(trace, 2)));
    try { unsafe(() => end(b, 1)); }
    catch (failure) {
        trace.add(failure.message === "close" ? 3 : 9);
        unsafe(() => put(b, 1, new Item(trace, 4)));
        unsafe(() => end(b, 1));
    }
    finally { unsafe(() => end(b, 0)); }
    unsafe(() => free(move(b)));
    return trace.value();
}
