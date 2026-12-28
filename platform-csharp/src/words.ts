import { attr, native } from "lang:attributes";
import { Plain } from "lang:capabilities";
import { WordLayout } from "./WordLayout.cs";

attr(native({ binds: WordLayout.ByteSize, thread: "any", fails: false, reenters: false,
    requires: "nothing", types: [{ takes: "any" }] }));
export declare function byteSize<T extends Plain>(): uint64;

attr(native({ binds: WordLayout.ByteAlignment, thread: "any", fails: false, reenters: false,
    requires: "nothing", types: [{ takes: "any" }] }));
export declare function byteAlignment<T extends Plain>(): uint64;

attr(native({ binds: WordLayout.Barrier, thread: "any", fails: false, reenters: false, requires: "nothing" }));
declare function barrier(): void;

export function acquireFence(): void { barrier(); }
export function releaseFence(): void { barrier(); }
export function acqRelFence(): void { barrier(); }
export function seqCstFence(): void { barrier(); }
