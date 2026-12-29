import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "program", requires: "nothing" }), {
    f: native({ keeps: true, calls: ["later"], accepts: "native" }),
});
export declare function listen(f: owned<() => void>): void;
