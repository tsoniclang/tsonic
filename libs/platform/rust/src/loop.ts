import { typeid } from "lang:ast";
import {
    Executor as NativeExecutor,
    Reservation as NativeReservation,
    ProcessReservation as NativeProcessReservation,
    endthread as nativeEndthread,
    reserve_process,
    reserve_thread,
    reserve_executor,
} from "./native/loop.rs";
import { attr, native } from "lang:attributes";
import { once } from "lang:ownership";
import { Send, Sync, ThreadBound } from "lang:capabilities";
import { Allocation } from "./allocation";

// One slot table per execution. The callback inherits
// this particular executor even if its source signature has no inputs.
attr(native({ binds: NativeExecutor, category: "owner", release: "platform" }), {
    constructor: native({
        thread: "any",
        fails: true,
        reenters: false,
        requires: { text: "Create one executor for this driver entry. Close it before thread retirement." },
    }),
    enter: [
        native({
            receiver: { escapes: "no" },
            thread: "any",
            fails: true,
            reenters: true,
            requires: { text: "Enter on the owning thread once. Drain work before returning." },
        }),
        { body: native({ executor: "receiver", keeps: false, calls: ["during"], accepts: "passes" }) },
    ],
    close: native({
        receiver: { escapes: "no" },
        thread: "any",
        fails: true,
        reenters: true,
        requires: { text: "Retire this executor once, after its last entry and all pending work." },
    }),
});
export declare class Executor implements ThreadBound {
    constructor();
    enter(this: Executor, body: owned<once<() => void>>): void;
    close(this: mut<Executor>): void;
}

attr(
    native({
        binds: nativeEndthread,
        thread: "any",
        fails: true,
        reenters: true,
        requires: {
            text: "Retire slots once on actual thread exit, after its last executor. Never end them between pool jobs.",
        },
    }),
);
export declare function endthread(): void;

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
attr(
    native({
        binds: NativeReservation,
        category: "owner",
        release: "platform",
        types: [
            { takes: "any", storage: "exposed" },
            { takes: "any", storage: "exposed" },
        ],
    }),
    {
        current: native({
            receiver: { escapes: "no" },
            thread: "any",
            requires: "nothing",
            fails: false,
            reenters: false,
        }),
        publish: [
            native({
                thread: "any",
                fails: false,
                reenters: false,
                requires: "nothing",
            }),
            { retire: native({ executor: "owner", keeps: true, calls: ["later"], accepts: "native" }) },
        ],
    },
);
export declare class ExecutorReservation<H, T> implements ThreadBound {
    current(): Allocation<H, T> | null;
    publish(this: owned<ExecutorReservation<H, T>>, id: Allocation<H, T>, retire: owned<once<() => void>>): void;
}

// The slots of a thread outlive its last executor, so a retirement can neither need one nor fail.
attr(
    native({
        binds: NativeReservation,
        category: "owner",
        release: "platform",
        types: [
            { takes: "any", storage: "exposed" },
            { takes: "any", storage: "exposed" },
        ],
    }),
    {
        current: native({
            receiver: { escapes: "no" },
            thread: "any",
            requires: "nothing",
            fails: false,
            reenters: false,
        }),
        publish: [
            native({
                thread: "any",
                fails: false,
                reenters: false,
                requires: "nothing",
            }),
            { retire: native({ executor: "none", keeps: true, calls: ["later"], accepts: "no" }) },
        ],
    },
);
export declare class ThreadReservation<H, T> implements ThreadBound {
    current(): Allocation<H, T> | null;
    publish(this: owned<ThreadReservation<H, T>>, id: Allocation<H, T>, retire: owned<once<() => void>>): void;
}

// Detached readers can outlive the main thread. Once published, this
// root remains valid until process exit and has no retirement job.
attr(
    native({
        binds: NativeProcessReservation,
        category: "owner",
        release: "platform",
        types: [
            { takes: "any", storage: "exposed" },
            { takes: "any", storage: "exposed" },
        ],
    }),
    {
        current: native({
            receiver: { escapes: "no" },
            thread: "any",
            requires: "nothing",
            fails: false,
            reenters: false,
        }),
        publish: native({
            thread: "any",
            fails: false,
            reenters: false,
            requires: "nothing",
        }),
    },
);
export declare class ProcessReservation<H extends Send & Sync, T extends Send & Sync> implements ThreadBound {
    current(): Allocation<H, T> | null;
    publish(this: owned<ProcessReservation<H, T>>, id: Allocation<H, T>): void;
}

// A key names one closed type. Use it only inside its actual scope.
// On thread or executor shutdown invoke the jobs in reverse publication order.
attr(
    native({
        binds: reserve_process,
        thread: "any",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }, { takes: "any" }],
    }),
    { scope: native({ escapes: "no" }) },
);
declare function processSlot<H extends Send & Sync, T extends Send & Sync>(
    scope: ProcessScope,
    key: uint32,
): ProcessReservation<H, T>;
attr(
    native({
        binds: reserve_thread,
        thread: "any",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }, { takes: "any" }],
    }),
    { scope: native({ escapes: "no" }) },
);
declare function threadSlot<H, T>(scope: ThreadScope, key: uint32): ThreadReservation<H, T>;
attr(
    native({
        binds: reserve_executor,
        thread: "any",
        executor: "caller",
        requires: "nothing",
        fails: true,
        reenters: false,
        types: [{ takes: "any" }, { takes: "any" }],
    }),
    { scope: native({ escapes: "no" }) },
);
declare function executorSlot<H, T>(scope: ExecutorScope, key: uint32): ExecutorReservation<H, T>;

// The checked allocation type determines the entire key. The provider also
// receives its closed header and payload types at the private call.
export function reserve<H extends Send & Sync, T extends Send & Sync>(scope: ProcessScope): ProcessReservation<H, T> {
    return processSlot<H, T>(scope, typeid<Allocation<H, T>>());
}
export function reserve<H, T>(scope: ThreadScope): ThreadReservation<H, T> {
    return threadSlot<H, T>(scope, typeid<Allocation<H, T>>());
}
export function reserve<H, T>(scope: ExecutorScope): ExecutorReservation<H, T> {
    return executorSlot<H, T>(scope, typeid<Allocation<H, T>>());
}
