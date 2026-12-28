import { scope as run, Group as NativeGroup } from "tsonic_runtime::scope";
import { attr, native } from "lang:attributes";
import { Send, Sync } from "lang:capabilities";
import { mut, once, owned } from "lang:ownership";
import { Unsafe } from "lang:unsafe";

attr(native({ runtime: "thread.handle", category: "owner", release: "platform", types: [{ takes: "any" }] }), {
    join: native({ runtime: "thread.join", thread: "any", requires: "nothing", fails: true, reenters: false })
});
export declare class Thread<T extends Send> implements Unsafe<Send> {
    join(this: owned<Thread<T>>): T;
}

attr(native({ runtime: "thread.spawn", thread: "any", requires: "nothing", fails: true, reenters: false, types: [{ takes: "any" }] }), { job: native({ keeps: true, calls: ["during", "later", "foreign"], accepts: "native" }) });
export declare function spawn<T extends Send>(job: owned<once<() => T> & Send>): Thread<T>;

attr(native({ binds: NativeGroup, category: "owner", release: "platform" }), {
    spawn: [native({ thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
        { job: native({ region: "receiver" }) }]
});
export declare class Group {
    spawn(job: owned<() => void>): void;
}

attr(native({ binds: run, thread: "any", requires: "nothing" }),
    { body: native({ region: "fresh" }) });
export declare function scope(body: (s: Group) => void): void;

// Each Lock tracks the actual execution holding it. enter returns false
// only for reentry. Another execution waits until the grant is returned.
attr(native({ category: "owner", release: "platform" }), {
    constructor: native({ thread: "any", requires: "nothing", fails: true, reenters: false }),
    enter: native({ thread: "any", requires: "nothing", fails: true, reenters: false }),
    leave: native({ thread: "any", fails: false, reenters: false,
        requires: { text: "Release this execution's current grant once after its last use." } })
});
export declare class Lock implements Unsafe<Send>, Unsafe<Sync> {
    constructor();
    enter(): boolean;
    leave(): void;
}

// Wait atomically enrolls and relinquishes the grant. Both normal and
// failing returns hold it again. Notifications are never stored.
attr(native({ category: "owner", release: "platform" }), {
    constructor: native({ thread: "any", requires: "nothing", fails: true, reenters: false }),
    wait: [native({ thread: "any", fails: true, reenters: false,
        requires: { text: "Use one bound lock with the current grant held and no content loans." } }),
        { lock: native({ escapes: "no" }) }],
    notifyOne: native({ thread: "any", requires: "nothing", fails: false, reenters: false }),
    notifyAll: native({ thread: "any", requires: "nothing", fails: false, reenters: false })
});
export declare class WaitSet implements Unsafe<Send>, Unsafe<Sync> {
    constructor();
    wait(lock: Lock): void;
    notifyOne(): void;
    notifyAll(): void;
}
