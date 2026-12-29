import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "program", requires: "nothing" }), {
    f: native({ escapes: "no", calls: ["during"], accepts: "passes" }),
});
export declare function apply(f: (n: int32) => int32, n: int32): int32;
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }), {
    f: native({ keeps: true, calls: ["later"], accepts: "native" }),
});
export declare function cancel(f: owned<() => void>): void;
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }));
export declare function log(n: int32): void;
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }), {
    f: native({ keeps: true, calls: ["later"], accepts: "native" }),
});
export declare function submit(f: owned<() => void>): void;
