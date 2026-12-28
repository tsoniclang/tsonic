import { attr, native } from "lang:attributes";
import { Sendable, Shareable } from "lang:capabilities";
import { mut, once, owned } from "lang:ownership";
import { Guard, Mutex } from "lang:threads";
import { Unsafe } from "lang:unsafe";

export declare class Thread<T extends Sendable> implements Unsafe<Sendable> {
    join(this: owned<Thread<T>>): T;
}

export declare function spawn<T extends Sendable>(job: owned<once<() => T> & Sendable>): Thread<T>;

attr(native({ category: "owner", release: "platform" }), {
    spawn: [native({ thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
        { job: native({ region: "receiver" }) }]
});
export declare class Group {
    spawn(job: owned<() => void>): void;
}

attr(native({ thread: "any", requires: "nothing" }),
    { body: native({ region: "fresh" }) });
export declare function scope(body: (s: Group) => void): void;

attr(native({ category: "owner", release: "platform", types: [{ takes: "any" }] }), {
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

attr(native({ thread: "any", requires: "nothing", types: [{ takes: "any" }] }),
    { mutex: native({ escapes: "no" }) });
export declare function condition<T>(mutex: Mutex<T>): Condition<T>;
