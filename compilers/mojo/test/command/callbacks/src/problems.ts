import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function opaque(): void;
attr(native({ fails: true, reenters: true, thread: "program", requires: "nothing" }));
export declare function signal(): void;
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }), {
    failure: native({ escapes: "no" }),
});
export declare function inspect(failure: Error): void;
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }));
export declare function forward(failure: owned<Error>): Error;
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }), {
    failure: native({ escapes: "no" }),
});
export declare function inspectMaybe(failure: Error | null): void;
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }));
export declare function forwardMaybe(failure: owned<Error | null>): Error | null;
