import {
    Counts as nativeCounts,
    delay as nativeDelay,
    label as nativeLabel,
    count as nativeCount,
    twice as nativeTwice,
    parse as nativeParse,
    last as nativeLast,
    Meter as nativeMeter,
    mark as nativeMark,
    reset as nativeReset,
    counted as nativeCounted,
    change as nativeChange,
} from "./clock.mojo";
import { timeoutWait } from "common:timers";
import { attr, native } from "lang:attributes";
attr(native({ binds: nativeCounts, category: "owner", release: "platform" }), {
    constructor: native({ fails: false, requires: "nothing", thread: "program" }),
});
export declare class Counts {
    constructor();
}
attr(native({ binds: nativeDelay, fails: false, requires: "nothing", thread: "program" }));
export declare function delay(ms: uint32): uint32;
attr(native({ binds: nativeLabel, fails: true, requires: "nothing", thread: "program" }), {
    text: native({ escapes: "no" }),
});
export declare function label(text: string, fails: boolean): string;
attr(native({ binds: nativeCount, fails: false, requires: "nothing", thread: "program" }), {
    counts: native({ escapes: "no" }),
    label: native({ escapes: "no" }),
});
export declare function count(counts: mut<Counts>, label: string): uint32;
attr(native({ binds: nativeTwice, fails: true, requires: "nothing", thread: "program" }), {
    counts: native({ escapes: "no" }),
    label: native({ escapes: "no" }),
});
export declare function twice(counts: mut<Counts>, label: string): uint32;

export async function later(text: owned<string>, fails: owned<boolean>): Task<string> {
    await timeoutWait(delay(1), true);
    return label(text, fails);
}

attr(native({ binds: nativeParse, requires: "nothing", thread: "program" }));
export declare function parse(text: string): int32;
attr(native({ binds: nativeLast, requires: "nothing", thread: "program" }), { values: native({ escapes: "result" }) });
export declare function last<T>(values: T[]): borrow<T>;
attr(native({ binds: nativeMeter, category: "owner", release: "platform" }), {
    constructor: native({ fails: false, requires: "nothing", thread: "program" }),
    add: native({ requires: "nothing", thread: "program", receiver: { escapes: "no" } }),
    total: native({ fails: false, requires: "nothing", thread: "program", receiver: { escapes: "no" } }),
    largest: native({ fails: false, requires: "nothing", thread: "program" }),
});
export declare class Meter {
    constructor(start: uint32);
    add(this: mut<Meter>, step: uint32): void;
    total(): uint32;
    static largest(): uint32;
}
attr(native({ binds: nativeMark, fails: false, requires: "nothing", thread: "program" }), {
    text: native({ escapes: "no" }),
});
export declare function mark(text: string): void;
attr(native({ binds: nativeReset, fails: false, requires: "nothing", thread: "program" }), {
    meter: native({ escapes: "no" }),
});
export declare function reset(meter: mut<Meter>): void;
attr(native({ binds: nativeCounted, fails: false, requires: "nothing", thread: "program" }), {
    counts: native({ escapes: "no" }),
    meter: native({ escapes: "no" }),
    label: native({ escapes: "no" }),
});
export declare function counted(counts: mut<Counts>, meter: mut<Meter>, label: string): void;
attr(native({ binds: nativeChange, fails: false, requires: "nothing", thread: "program" }), {
    buffer: native({ escapes: "no" }),
});
export declare function change(buffer: mut<Slice<uint8>>): void;
