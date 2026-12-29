import { Counts as nativeCounts, framed as nativeFramed } from "./frame.mojo";
import { attr, native } from "lang:attributes";
attr(native({ binds: nativeCounts, category: "owner", release: "platform" }), {
    constructor: native({ fails: false, requires: "nothing", thread: "program" }),
});
export declare class Counts {
    constructor();
}
attr(native({ binds: nativeFramed, fails: false, requires: "nothing", thread: "program" }), {
    counts: native({ escapes: "no" }),
    text: native({ escapes: "no" }),
});
export declare function framed(counts: mut<Counts>, text: string): string;
