import {
    Handle as NativeHandle,
    Grant as NativeGrant,
    Lock as NativeLock,
    WaitSet as NativeWaitSet,
    start as nativeStart,
    submit as nativeSubmit,
} from "./native/threads.rs";
import { scope as run, Group as NativeGroup } from "tsonic_runtime::scope";
import { attr, native } from "lang:attributes";
import { Send, Sync, ThreadBound, MustNotSuspend } from "lang:capabilities";
import { mut, once, owned } from "lang:ownership";
import { Unsafe } from "lang:unsafe";

// A detached handle retires only the native execution. The job and
// the joiner share an ets completion. No provider stores a result T.
attr(native({ binds: NativeHandle, category: "owner", release: "platform" }), {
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

// Submission ends at acceptance. The pool receives neither a result
// value nor the suspended callback of the submitting executor.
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

// Only a successful acquisition returns a grant. The lock outlives it.
attr(native({ binds: NativeLock, category: "owner", release: "platform" }), {
    constructor: native({ thread: "any", requires: "nothing", fails: true, reenters: false }),
    enter: native({
        receiver: { escapes: "result" },
        thread: "any",
        requires: "nothing",
        fails: true,
        reenters: false,
    }),
});
export declare class Lock implements Unsafe<Send>, Unsafe<Sync> {
    constructor();
    enter(): origins<Grant, this>;
}

attr(native({ binds: NativeGrant, category: "owner", release: "platform" }), {
    leave: native({
        receiver: { escapes: "no", writes: ["contents", "none"] },
        thread: "any",
        fails: false,
        reenters: false,
        requires: "nothing",
    }),
});
export declare class Grant implements ThreadBound, MustNotSuspend {
    private readonly lock: borrow<Lock>;
    leave(this: mut<Grant>): void;
}

// Wait atomically enrolls and relinquishes the grant. Both normal and
// failing returns hold it again. A foreign lock returns false without release.
attr(native({ binds: NativeWaitSet, category: "owner", release: "platform" }), {
    constructor: native({ thread: "any", requires: "nothing", fails: true, reenters: false }),
    wait: [
        native({
            receiver: { escapes: "no" },
            thread: "any",
            fails: true,
            reenters: false,
            requires: "nothing",
        }),
        { grant: native({ escapes: "no", writes: ["contents", "contents"] }) },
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
    wait(grant: mut<Grant>): boolean;
    notifyOne(): void;
    notifyAll(): void;
}
