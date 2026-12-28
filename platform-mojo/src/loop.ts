import { Executor as NativeExecutor, Reservation as NativeReservation, ProcessReservation as NativeProcessReservation,
    reserve_process, reserve_thread, reserve_executor } from "./loop.mojo";
import { attr, native } from "lang:attributes";
import { once } from "lang:ownership";
import { Send, Sync, ThreadBound } from "lang:capabilities";
import { Allocation } from "./allocation";

// Passed implicitly at caller-executor declarations. There is no
// process-global executor and no second event loop.
attr(native({ binds: NativeExecutor, category: "handle", identity: true }));
export declare class Executor implements ThreadBound { private constructor(); }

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

// Detached readers can outlive the main thread. Once published, this
// root remains valid until process exit and has no retirement job.
attr(native({ binds: NativeProcessReservation, category: "owner", release: "platform", types: [{ takes: "any" }, { takes: "any" }] }), {
    current: native({ thread: "any", requires: "nothing", fails: false, reenters: false }),
    publish: native({ thread: "any", fails: false, reenters: false,
        requires: { text: "Publish a process-lifetime allocation once into this vacant process slot." } })
});
export declare class ProcessReservation<H extends Send & Sync, T extends Send & Sync> implements ThreadBound {
    private constructor();
    current(): Allocation<H, T> | null;
    publish(this: owned<ProcessReservation<H, T>>, id: Allocation<H, T>): void;
}

// A key names one closed type. Use it only inside its actual scope.
// On thread or executor shutdown invoke the jobs in reverse publication order.
attr(native({ binds: reserve_process, thread: "any", requires: { text: "Use the unique closed type key with the same header, payload and cleanup in this scope." }, fails: true, reenters: false,
    types: [{ takes: "any" }, { takes: "any" }] }));
export declare function reserve<H extends Send & Sync, T extends Send & Sync>(scope: ProcessScope, key: uint32): ProcessReservation<H, T>;
attr(native({ binds: reserve_thread, thread: "any", requires: { text: "Use the unique closed type key with the same header, payload and cleanup in this scope." }, fails: true, reenters: false,
    types: [{ takes: "any" }, { takes: "any" }] }));
export declare function reserve<H, T>(scope: ThreadScope, key: uint32): Reservation<H, T>;
attr(native({ binds: reserve_executor, thread: "program", executor: "caller", requires: { text: "Use the unique closed type key with the same header, payload and cleanup in this scope." }, fails: true, reenters: false,
    types: [{ takes: "any" }, { takes: "any" }] }));
export declare function reserve<H, T>(scope: ExecutorScope, key: uint32): Reservation<H, T>;
