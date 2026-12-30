import {
    Handle as nativeHandle,
    start as nativeStart,
    submit as nativeSubmit,
    Lock as nativeLock,
    WaitSet as nativeWaitSet,
} from "./native/threads.mojo";
import { attr, native } from "lang:attributes";
import { Send, Sync } from "lang:capabilities";
import { mut, once, owned } from "lang:ownership";
import { Unsafe } from "lang:unsafe";
import { Group as NativeGroup, scope as run } from "./native/threads.mojo";

// A detached handle retires only the native execution. The job and
// the joiner share an ets completion. No provider stores a result T.
attr(native({ binds: nativeHandle, category: "owner", release: "platform" }), {
    join: native({ thread: "any", requires: "nothing", fails: true, reenters: false }),
});
export declare class Handle implements Unsafe<Send> {
    join(this: owned<Handle>): void;
}

// Fail before acceptance or invoke the job once. On a failed handoff
// the original ets cleanup runs. There is no retry after acceptance.
attr(native({ binds: nativeStart, thread: "any", requires: "nothing", fails: true, reenters: false }), {
    job: native({ executor: "fresh", keeps: true, calls: ["later", "foreign"], accepts: "native" }),
});
export declare function start(job: owned<once<() => void> & Send>): Handle;

// Only the transfer of a void job belongs to the pool.
attr(native({ binds: nativeSubmit, thread: "any", requires: "nothing", fails: true, reenters: false }), {
    job: native({ executor: "fresh", keeps: true, calls: ["later", "foreign"], accepts: "native" }),
});
export declare function submit(job: owned<once<() => void> & Send>): void;

attr(native({ binds: NativeGroup, category: "owner", release: "platform" }), {
    spawn: [
        native({ thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
        { job: native({ region: "receiver" }) },
    ],
});
export declare class Group {
    spawn(job: owned<() => void>): void;
}

attr(native({ binds: run, thread: "any", requires: "nothing" }), { body: native({ region: "fresh" }) });
export declare function scope(body: (s: Group) => void): void;

// Each Lock tracks the actual execution holding it. enter returns false
// only for reentry. Another execution waits until the grant is returned.
attr(native({ binds: nativeLock, category: "owner", release: "platform" }), {
    constructor: native({ thread: "any", requires: "nothing", fails: false, reenters: false }),
    enter: native({ receiver: { escapes: "no" }, thread: "any", requires: "nothing", fails: false, reenters: false }),
    leave: native({
        receiver: { escapes: "no" },
        thread: "any",
        fails: false,
        reenters: false,
        requires: { text: "Release this execution's current grant once after its last use." },
    }),
});
export declare class Lock implements Unsafe<Send>, Unsafe<Sync> {
    constructor();
    enter(): boolean;
    leave(): void;
}

// The first wait fixes the lock identity. A foreign lock returns false
// with the grant untouched. Reacquire before returning true or failing.
attr(native({ binds: nativeWaitSet, category: "owner", release: "platform" }), {
    constructor: native({ thread: "any", requires: "nothing", fails: false, reenters: false }),
    wait: [
        native({
            receiver: { escapes: "no" },
            thread: "any",
            fails: true,
            reenters: false,
            requires: { text: "Hold the current grant with no content loans." },
        }),
        { lock: native({ escapes: "no" }) },
    ],
    notifyOne: native({
        receiver: { escapes: "no" },
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
    notifyAll: native({
        receiver: { escapes: "no" },
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
});
export declare class WaitSet implements Unsafe<Send>, Unsafe<Sync> {
    constructor();
    wait(lock: Lock): boolean;
    notifyOne(): void;
    notifyAll(): void;
}
