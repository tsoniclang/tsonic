import { attr, native } from "lang:attributes";
attr(native({ runtime: "target.linux", fails: false, reenters: false, thread: "any", requires: "nothing" }));
export declare function linux(): boolean;
attr(
    native({
        runtime: "failure.damaged",
        fails: false,
        ends: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
    }),
    { message: native({ escapes: "no" }) },
);
export declare function damaged(message: string): never;
