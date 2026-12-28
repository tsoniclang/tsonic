import { attr, native } from "lang:attributes";
import { Sendable, Shareable } from "lang:capabilities";
import { once } from "lang:ownership";
import { Unsafe } from "lang:unsafe";
import { Guard, Mutex } from "lang:threads";
import { condition as create, Condition as NativeCondition, Group as NativeGroup, scope as run } from "./threads.mojo";

attr(native({ runtime: "thread.handle", category: "owner", release: "platform", types: [{ takes: "any" }] }), {
    join: native({ runtime: "thread.join", thread: "any", requires: "nothing", fails: true, reenters: false })
});
export declare class Thread<T extends Sendable> implements Unsafe<Sendable> {
    join(this: owned<Thread<T>>): T;
}

attr(native({ runtime: "thread.spawn", thread: "any", requires: "nothing", fails: true, reenters: false, types: [{ takes: "any" }] }), { job: native({ keeps: true, calls: ["during", "later", "foreign"], accepts: "native" }) });
export declare function spawn<T extends Sendable>(job: owned<once<() => T> & Sendable>): Thread<T>;

attr(native({ binds: NativeCondition, category: "owner", release: "platform", types: [{ takes: "any" }] }), {
    wait: [native({ thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
        { g: native({ guard: "exclusive", escapes: "no" }) }],
    signal: native({ thread: "any", requires: "nothing", fails: false, reenters: false, receiver: { escapes: "no" } }),
    signalAll: native({ thread: "any", requires: "nothing", fails: false, reenters: false, receiver: { escapes: "no" } })
});
export declare class Condition<T> implements Unsafe<Sendable>, Unsafe<Shareable> {
    wait(g: mut<Guard<T>>): void;
    signal(): void;
    signalAll(): void;
}

attr(native({ binds: create, thread: "any", requires: "nothing", types: [{ takes: "any" }] }),
    { mutex: native({ escapes: "no" }) });
export declare function condition<T>(mutex: Mutex<T>): Condition<T>;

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
