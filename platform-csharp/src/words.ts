import { attr, native } from "lang:attributes";
import { Plain } from "lang:capabilities";
import { WordAccess } from "./native/WordAccess.cs";

attr(native({ binds: WordAccess.ByteSize, thread: "any", fails: false, reenters: false,
    requires: "nothing", types: [{ takes: "any" }] }));
export declare function byteSize<T extends Plain>(): uint64;

attr(native({ binds: WordAccess.ByteAlignment, thread: "any", fails: false, reenters: false,
    requires: "nothing", types: [{ takes: "any" }] }));
export declare function byteAlignment<T extends Plain>(): uint64;

attr(native({ binds: WordAccess.Barrier, thread: "any", fails: false, reenters: false, requires: "nothing" }));
declare function barrier(): void;

export function acquireFence(): void { barrier(); }
export function releaseFence(): void { barrier(); }
export function acqRelFence(): void { barrier(); }
export function seqCstFence(): void { barrier(); }
