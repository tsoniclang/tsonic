import {
    Loop,
    Executor as NativeExecutor,
    Reservation as NativeReservation,
    ProcessReservation as NativeProcessReservation,
} from "./native/Loop.cs";
import { unsafe } from "lang:unsafe";
import { attr, native } from "lang:attributes";
import { mut, once, owned } from "lang:ownership";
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
        binds: Loop.endthread,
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
                requires: {
                    text: "Publish into this vacant scope only. Retire the identity in the supplied job exactly once.",
                },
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
                requires: {
                    text: "Publish into this vacant scope only. Retire the identity in the supplied job exactly once.",
                },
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
            requires: { text: "Publish a process-lifetime allocation once into this vacant process slot." },
        }),
    },
);
export declare class ProcessReservation<H extends Send & Sync, T extends Send & Sync> implements ThreadBound {
    current(): Allocation<H, T> | null;
    publish(this: owned<ProcessReservation<H, T>>, id: Allocation<H, T>): void;
}

attr(
    native({
        binds: Loop.process,
        thread: "any",
        requires: { text: "Use the unique closed type key with the same header, payload and cleanup in this scope." },
        fails: true,
        reenters: false,
        types: [{ takes: "any" }, { takes: "any" }],
    }),
);
declare function processSlot<H extends Send & Sync, T extends Send & Sync>(key: uint32): ProcessReservation<H, T>;

attr(
    native({
        requires: { text: "Use the unique closed type key with the same header, payload and cleanup in this scope." },
    }),
);
export function reserve<H extends Send & Sync, T extends Send & Sync>(
    scope: ProcessScope,
    key: uint32,
): ProcessReservation<H, T> {
    return unsafe(() => processSlot<H, T>(key));
}

attr(
    native({
        binds: Loop.thread,
        thread: "any",
        requires: { text: "Use the unique closed type key with the same header, payload and cleanup in this scope." },
        fails: true,
        reenters: false,
        types: [{ takes: "any" }, { takes: "any" }],
    }),
);
declare function threadSlot<H, T>(key: uint32): ThreadReservation<H, T>;

attr(
    native({
        requires: { text: "Use the unique closed type key with the same header, payload and cleanup in this scope." },
    }),
);
export function reserve<H, T>(scope: ThreadScope, key: uint32): ThreadReservation<H, T> {
    return unsafe(() => threadSlot<H, T>(key));
}

attr(
    native({
        binds: Loop.executor,
        thread: "any",
        executor: "caller",
        requires: { text: "Use the unique closed type key with the same header, payload and cleanup in this scope." },
        fails: true,
        reenters: false,
        types: [{ takes: "any" }, { takes: "any" }],
    }),
);
declare function executorSlot<H, T>(key: uint32): ExecutorReservation<H, T>;

attr(
    native({
        requires: { text: "Use the unique closed type key with the same header, payload and cleanup in this scope." },
    }),
);
export function reserve<H, T>(scope: ExecutorScope, key: uint32): ExecutorReservation<H, T> {
    return unsafe(() => executorSlot<H, T>(key));
}
