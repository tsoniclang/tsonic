import { Reservation as NativeReservation } from "./Loop.cs";
import { attr, native } from "lang:attributes";
import { once } from "lang:ownership";
import { Send, Sync, ThreadBound } from "lang:capabilities";
import { Allocation } from "./allocation";

export class ProcessScope {}
export class ThreadScope {}
export class ExecutorScope {}
export const process = new ProcessScope();
export const thread = new ThreadScope();
export const executor = new ExecutorScope();

// A vacant reservation serializes the initializer. Reserve publication
// space before handing it out. Detect self reentry instead of blocking.
// An abandoned reservation rolls back and wakes contenders. An occupied
// reservation carries only the stable identity, without a registry lock.
attr(native({ binds: NativeReservation, category: "owner", release: "platform", types: [{ takes: "any" }, { takes: "any" }] }), {
    current: native({ thread: "any", requires: "nothing", fails: false, reenters: false }),
    publish: [native({ thread: "any", fails: false, reenters: false,
        requires: { text: "Publish into this vacant scope only. Retire the identity in the supplied job exactly once." } }),
        { retire: native({ keeps: true, calls: ["later"], accepts: "native" }) }]
});
export declare class Reservation<H, T> implements ThreadBound {
    private constructor();
    current(): Allocation<H, T> | null;
    publish(this: owned<Reservation<H, T>>, id: Allocation<H, T>, retire: owned<once<() => void>>): void;
}

// Registration keys use scope identity and both closed type arguments.
// On scope shutdown invoke the jobs in reverse publication order.
attr(native({ thread: "any", requires: "nothing", fails: true, reenters: false,
    types: [{ takes: "any" }, { takes: "any" }] }));
export declare function reserve<H extends Send & Sync, T extends Send & Sync>(scope: ProcessScope): Reservation<H, T>;
attr(native({ thread: "any", requires: "nothing", fails: true, reenters: false,
    types: [{ takes: "any" }, { takes: "any" }] }));
export declare function reserve<H, T>(scope: ThreadScope): Reservation<H, T>;
attr(native({ thread: "program", executor: "caller", requires: "nothing", fails: true, reenters: false,
    types: [{ takes: "any" }, { takes: "any" }] }));
export declare function reserve<H, T>(scope: ExecutorScope): Reservation<H, T>;

attr(native({ thread: "program", executor: "caller", requires: "nothing", fails: true, reenters: false }));
export declare function idle(): int64;
