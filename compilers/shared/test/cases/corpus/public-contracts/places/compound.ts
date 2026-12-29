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

class Row {
    n: int32;
    trace: borrow<Trace, trace>;
    constructor(trace: Trace) { this.trace = trace; this.n = 7; }
    [operators.index](this: Row, key: int32): borrow<int32, this> { return this.n; }
    [operators.indexMut](this: mut<Row>, key: int32): mut<int32, this> {
        this.trace.add(3);
        if (key === 2) throw new Error("slot");
        return this.n;
    }
}
function base(row: mut<Row>, trace: Trace): mut<Row, row> { trace.add(1); return row; }
function key(trace: Trace, fail: int32): int32 {
    trace.add(2);
    if (fail === 1) throw new Error("key");
    return fail;
}
function operand(trace: Trace, fail: int32): int32 {
    trace.add(4);
    if (fail === 3) throw new Error("operand");
    return 2;
}
export function run(fail: int32): int32 {
    const trace = new Trace();
    let row = new Row(trace);
    try { base(row, trace)[key(trace, fail)] += operand(trace, fail); }
    catch (error) { trace.add(5); }
    finally { trace.add(6); }
    return trace.value() * 10 + row.n;
}
