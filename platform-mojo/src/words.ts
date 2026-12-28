import { attr, native } from "lang:attributes";
import { Plain } from "lang:capabilities";
import {
    byte_size, byte_alignment, fence_acquire, fence_release, fence_acquire_release, fence_sequential
} from "./word_ops.mojo";

attr(native({ binds: byte_size, thread: "any", fails: false, reenters: false,
    requires: "nothing", types: [{ takes: "any" }] }));
export declare function byteSize<T extends Plain>(): uint64;

attr(native({ binds: byte_alignment, thread: "any", fails: false, reenters: false,
    requires: "nothing", types: [{ takes: "any" }] }));
export declare function byteAlignment<T extends Plain>(): uint64;

attr(native({ binds: fence_acquire, thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function acquireFence(): void;
attr(native({ binds: fence_release, thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function releaseFence(): void;
attr(native({ binds: fence_acquire_release, thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function acqRelFence(): void;
attr(native({ binds: fence_sequential, thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function seqCstFence(): void;
