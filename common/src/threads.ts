import { attr, native } from "lang:attributes";
import { Sendable } from "lang:capabilities";
import { once } from "lang:ownership";
import { acquireFence, releaseFence, acqRelFence, seqCstFence } from "platform:words";

export { Thread, spawn, Group, scope, Condition, condition } from "platform:threads";
export { slot, process, thread, executor } from "platform:loop";
export { channel, sendAsync, receiveAsync } from "./threads/channel";
export type { Channel, Received, Receiver, Sender } from "./threads/channel";

attr(native({ runtime: "task.spawn", thread: "any", requires: "nothing", fails: true, reenters: false, failslater: true, failsclose: true, types: [{ takes: "any" }] }), { job: native({ keeps: true, calls: ["during", "later", "foreign"], accepts: "native" }) });
export declare function pooled<T extends Sendable>(job: owned<once<() => T> & Sendable>): Task<T>;

export const Relaxed: uint8 = 0;
export const Acquire: uint8 = 1;
export const Release: uint8 = 2;
export const AcqRel: uint8 = 3;
export const SeqCst: uint8 = 4;

export function fence(order: uint8): void {
    switch (order) {
        case Acquire: acquireFence(); return;
        case Release: releaseFence(); return;
        case AcqRel: acqRelFence(); return;
        case SeqCst: seqCstFence(); return;
        default: throw new Error("A fence requires Acquire, Release, AcqRel or SeqCst");
    }
}
