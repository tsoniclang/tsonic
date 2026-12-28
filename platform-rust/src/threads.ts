import { condition as create, Condition as NativeCondition } from "tsonic_runtime::mutex";
import { scope as run, Group as NativeGroup } from "tsonic_runtime::scope";
import { attr, native } from "lang:attributes";
import { Guard, Mutex } from "lang:threads";
import { Sendable, Shareable } from "lang:capabilities";
import { mut, once, owned } from "lang:ownership";
import { Unsafe } from "lang:unsafe";

attr(native({ runtime: "thread.handle", category: "owner", release: "platform", types: [{ takes: "any" }] }), {
    join: native({ runtime: "thread.join", thread: "any", requires: "nothing", fails: true, reenters: false })
});
export declare class Thread<T extends Sendable> implements Unsafe<Sendable> {
    join(this: owned<Thread<T>>): T;
}

attr(native({ runtime: "thread.spawn", thread: "any", requires: "nothing", fails: true, reenters: false, types: [{ takes: "any" }] }), { job: native({ keeps: true, calls: ["during", "later", "foreign"], accepts: "native" }) });
export declare function spawn<T extends Sendable>(job: owned<once<() => T> & Sendable>): Thread<T>;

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

attr(native({ binds: NativeCondition, category: "owner", release: "platform", types: [{ takes: "any" }] }), {
    wait: [native({ thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
        { g: native({ guard: "exclusive", escapes: "no" }) }],
    signal: native({ thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
    signalAll: native({ thread: "any", requires: "nothing", receiver: { escapes: "no" } })
});
export declare class Condition<T> implements Unsafe<Sendable>, Unsafe<Shareable> {
    wait(g: mut<Guard<T>>): void;
    signal(): void;
    signalAll(): void;
}

attr(native({ binds: create, thread: "any", requires: "nothing", types: [{ takes: "any" }] }),
    { mutex: native({ escapes: "no" }) });
export declare function condition<T>(mutex: Mutex<T>): Condition<T>;
