import { Grant as HostGrant, Lock as HostLock, WaitSet as HostWaitSet } from "./native/threads.js";
import { drop } from "lang:classes";
import { attr, native } from "lang:attributes";
import { Send, Sync, ThreadBound, MustNotSuspend } from "lang:capabilities";
import { mut, once } from "lang:ownership";
import { Unsafe } from "lang:unsafe";

// A detached handle retires only the native execution. The job and
// the joiner share an ets completion. No provider stores a result T.
attr(native({ category: "owner", release: "platform" }), {
    join: native({ thread: "any", requires: "nothing", fails: true, reenters: false }),
});
export declare class Handle implements Unsafe<Send> {
    join(this: owned<Handle>): void;
}

// Fail before acceptance or invoke the job once. On a failed handoff
// the original ets cleanup runs. There is no retry after acceptance.
attr(native({ thread: "any", requires: "nothing", fails: true, reenters: false }), {
    job: native({ executor: "fresh", keeps: true, calls: ["later", "foreign"], accepts: "native" }),
});
export declare function start(job: owned<once<() => void> & Send>): Handle;

// Submission ends at acceptance. The pool receives neither a result
// value nor the suspended callback of the submitting executor.
attr(native({ thread: "any", requires: "nothing", fails: true, reenters: false }), {
    job: native({ executor: "fresh", keeps: true, calls: ["later", "foreign"], accepts: "native" }),
});
export declare function submit(job: owned<once<() => void> & Send>): void;

attr(native({ category: "owner", release: "platform" }), {
    spawn: [
        native({ thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
        { job: native({ region: "receiver" }) },
    ],
});
export declare class Group {
    spawn(job: owned<() => void>): void;
}

attr(native({ thread: "any", requires: "nothing" }), { body: native({ region: "fresh" }) });
export declare function scope(body: (s: Group) => void): void;

// Only a successful acquisition returns a grant. The lock outlives it.
attr(native({ binds: HostLock, category: "owner", release: "platform" }), {
    constructor: native({ thread: "any", requires: "nothing", fails: true, reenters: false }),
    enter: native({
        receiver: { escapes: "result" },
        thread: "any",
        requires: "nothing",
        fails: true,
        reenters: false,
    }),
});
declare class NativeLock implements Unsafe<Send>, Unsafe<Sync> {
    constructor();
    enter(): origins<NativeGrant, this>;
}

attr(native({ binds: HostGrant, category: "owner", release: "platform" }), {
    release: native({
        receiver: { escapes: "no", writes: ["contents", "none"] },
        thread: "any",
        fails: false,
        reenters: false,
        requires: "nothing",
    }),
});
declare class NativeGrant implements ThreadBound, MustNotSuspend {
    private readonly lock: borrow<NativeLock>;
    release(this: mut<NativeGrant>): void;
}

// The first wait records the lock identity. Return false for another
// lock without releasing it. Otherwise enroll and release atomically,
// then reacquire before returning true or throwing. Never save a signal.
attr(native({ binds: HostWaitSet, category: "owner", release: "platform" }), {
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
declare class NativeWaitSet implements Unsafe<Send>, Unsafe<Sync> {
    constructor();
    wait(grant: mut<NativeGrant>): boolean;
    notifyOne(): void;
    notifyAll(): void;
}

export class Lock implements Unsafe<Send>, Unsafe<Sync> {
    private readonly lock: NativeLock;

    constructor() {
        this.lock = new NativeLock();
    }

    enter(): origins<Grant, this> {
        return new Grant(this.lock);
    }
}

// Only the compiler can call the hook. The reusable native grant never
// crosses the provider boundary by itself.
export class Grant implements ThreadBound, MustNotSuspend {
    private held: origins<NativeGrant, lock>;

    constructor(lock: NativeLock) {
        this.held = lock.enter();
    }

    park(this: mut<Grant>, set: NativeWaitSet): boolean {
        return set.wait(this.held);
    }

    @drop
    release(this: mut<Grant>): void {
        this.held.release();
    }
}

export class WaitSet implements Unsafe<Send>, Unsafe<Sync> {
    private readonly set: NativeWaitSet;

    constructor() {
        this.set = new NativeWaitSet();
    }

    wait(grant: mut<Grant>): boolean {
        return grant.park(this.set);
    }

    notifyOne(): void {
        this.set.notifyOne();
    }

    notifyAll(): void {
        this.set.notifyAll();
    }
}
