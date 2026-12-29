import {
    acquireFence as HostAcquireFence,
    releaseFence as HostReleaseFence,
    acqRelFence as HostAcqRelFence,
    seqCstFence as HostSeqCstFence,
} from "./native/words.js";
import { attr, native } from "lang:attributes";

// The engine implements fences on a private shared word.
attr(native({ binds: HostAcquireFence, thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function acquireFence(): void;
attr(native({ binds: HostReleaseFence, thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function releaseFence(): void;
attr(native({ binds: HostAcqRelFence, thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function acqRelFence(): void;
attr(native({ binds: HostSeqCstFence, thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function seqCstFence(): void;
