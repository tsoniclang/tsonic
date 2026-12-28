import { attr, native } from "lang:attributes";
import { fence_acquire, fence_release, fence_acquire_release, fence_sequential } from "./native/word_ops.mojo";

attr(native({ binds: fence_acquire, thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function acquireFence(): void;
attr(native({ binds: fence_release, thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function releaseFence(): void;
attr(native({ binds: fence_acquire_release, thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function acqRelFence(): void;
attr(native({ binds: fence_sequential, thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function seqCstFence(): void;
