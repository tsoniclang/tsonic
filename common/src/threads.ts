import { attr, native } from "lang:attributes";
import { Send, Sync } from "lang:capabilities";
import { once } from "lang:ownership";
import { Arc } from "./arc";
import { Rc } from "./rc";
import { ProcessScope, ThreadScope, ExecutorScope, slot as store } from "platform:loop";

export { Thread, spawn, Group, scope } from "platform:threads";
export { process, thread, executor } from "platform:loop";
export { channel, sendAsync, receiveAsync } from "./threads/channel";
export type { Channel, Received, Receiver, Sender } from "./threads/channel";

attr(native({ runtime: "task.spawn", thread: "any", requires: "nothing", fails: true, reenters: false, failslater: true, failsclose: true, types: [{ takes: "any" }] }), { job: native({ keeps: true, calls: ["during", "later", "foreign"], accepts: "native" }) });
export declare function pooled<T extends Send>(job: owned<once<() => T> & Send>): Task<T>;

export function slot<T extends Send & Sync>(scope: ProcessScope, make: owned<() => T>): Arc<T> {
    return store<Arc<T>>(scope, move((): Arc<T> => new Arc<T>(make())));
}

export function slot<T>(scope: ThreadScope, make: owned<() => T>): Rc<T> {
    return store<Rc<T>>(scope, move((): Rc<T> => new Rc<T>(make())));
}

export function slot<T>(scope: ExecutorScope, make: owned<() => T>): Rc<T> {
    return store<Rc<T>>(scope, move((): Rc<T> => new Rc<T>(make())));
}
