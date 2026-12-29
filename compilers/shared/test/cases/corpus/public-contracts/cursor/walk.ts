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

import { operators } from "lang:arithmetic";
import { drop } from "lang:classes";
import { started } from "./boundary";

// The hook finishes normally. Releasing the suspended sequence runs its failing finalizer.
function* pending(): Sequence<int32> {
    try { yield 1; }
    finally { throw new Error("close"); }
}
class Scan {
    trace: borrow<Trace, trace>;
    values: borrow<int32[], values>;
    fail: int32;
    at: uint32;
    constructor(trace: Trace, values: int32[], fail: int32) {
        this.trace = trace;
        this.values = values;
        this.fail = fail;
        this.at = 0;
    }
    [operators.next](this: mut<Scan>): borrow<int32 | null, values> {
        this.trace.add(2);
        if (this.at === 1 && this.fail === 2) throw new Error("next");
        if (this.at === this.values.len()) return null;
        const old = this.at;
        this.at += 1;
        return this.values[old];
    }
    @drop close(this: mut<Scan>): void {
        this.trace.add(5);
        if (this.fail === 3) { const items = started(pending()); }
    }
}
class Range {
    trace: borrow<Trace, trace>;
    values: int32[];
    fail: int32;
    constructor(trace: Trace, fail: int32) {
        this.trace = trace;
        this.values = [3, 4];
        this.fail = fail;
    }
    [operators.iterate](this: Range): origins<Scan, this> {
        this.trace.add(1);
        return new Scan(this.trace, this.values, this.fail);
    }
}

export function run(mode: int32): int32 {
    const trace = new Trace();
    const range = new Range(trace, mode);
    try {
        for (const value of range) {
            trace.add(value);
            if (mode === 1 || mode === 3) break;
        }
    } catch (failure) { trace.add(failure.message === (mode === 3 ? "close" : "next") ? 6 : 9); }
    finally { trace.add(7); }
    return trace.value();
}
