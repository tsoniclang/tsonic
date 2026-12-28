import { attr, native } from "lang:attributes";

// JavaScript has no shared-thread fence provider.
attr(native({ thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function acquireFence(): void;
attr(native({ thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function releaseFence(): void;
attr(native({ thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function acqRelFence(): void;
attr(native({ thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function seqCstFence(): void;
