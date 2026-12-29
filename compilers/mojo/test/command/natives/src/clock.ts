import { attr, native } from "lang:attributes";
attr(native({ requires: "nothing", thread: "program" }));
export declare function sleep(ms: uint32): Task<void>;
attr(native({ requires: "nothing", thread: "program" }));
export declare function later(text: string, fails: boolean): Task<string>;
attr(native({ fails: false, requires: "nothing", thread: "program" }));
export declare function count(label: string): uint32;
attr(native({ requires: "nothing", thread: "program" }));
export declare function twice(label: string): Task<uint32>;
attr(native({ requires: "nothing", thread: "program" }));
export declare function parse(text: string): int32;
attr(native({ requires: "nothing", thread: "program" }), { values: native({ escapes: "result" }) });
export declare function last<T>(values: T[]): borrow<T>;
attr(native({ category: "owner", release: "platform" }), {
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
attr(native({ fails: false, requires: "nothing", thread: "program" }), { text: native({ escapes: "no" }) });
export declare function mark(text: string): void;
attr(native({ fails: false, requires: "nothing", thread: "program" }), { meter: native({ escapes: "no" }) });
export declare function reset(meter: mut<Meter>): void;
attr(native({ fails: false, requires: "nothing", thread: "program" }), { meter: native({ escapes: "no" }) });
export declare function counted(meter: mut<Meter>, label: string): void;
attr(native({ fails: false, requires: "nothing", thread: "program" }), { buffer: native({ escapes: "no" }) });
export declare function change(buffer: mut<Slice<uint8>>): void;
