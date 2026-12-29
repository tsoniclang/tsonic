import { attr, native } from "lang:attributes";
import { WordAccess } from "./native/WordAccess.cs";

attr(native({ binds: WordAccess.Barrier, thread: "any", fails: false, reenters: false, requires: "nothing" }));
declare function barrier(): void;

export function acquireFence(): void {
    barrier();
}
export function releaseFence(): void {
    barrier();
}
export function acqRelFence(): void {
    barrier();
}
export function seqCstFence(): void {
    barrier();
}
