import { attr, native } from "lang:attributes";
import { Sendable } from "lang:capabilities";
import { once } from "lang:ownership";

export { Thread, spawn, Group, scope, Condition, condition } from "platform:threads";
export { slot, process, thread, executor } from "platform:loop";
export { channel, sendAsync, receiveAsync } from "./threads/channel";
export type { Channel, Received, Receiver, Sender } from "./threads/channel";

attr(native({ runtime: "task.spawn", thread: "any", requires: "nothing", fails: true, reenters: false, failslater: true, failsclose: true, types: [{ takes: "any" }] }), { job: native({ keeps: true, calls: ["during", "later", "foreign"], accepts: "native" }) });
export declare function pooled<T extends Sendable>(job: owned<once<() => T> & Sendable>): Task<T>;
