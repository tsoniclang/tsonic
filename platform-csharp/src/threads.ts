import { attr, native } from "lang:attributes";
import { Sendable } from "lang:capabilities";
import { once } from "lang:ownership";
import { Unsafe } from "lang:unsafe";

attr(native({ runtime: "thread.handle", category: "owner", release: "platform", types: [{ takes: "any" }] }), {
    join: native({ runtime: "thread.join", thread: "any", requires: "nothing", fails: true, reenters: false })
});
export declare class Thread<T extends Sendable> implements Unsafe<Sendable> {
    join(this: owned<Thread<T>>): T;
}

attr(native({ runtime: "thread.spawn", thread: "any", requires: "nothing", fails: true, reenters: false, types: [{ takes: "any" }] }), { job: native({ keeps: true, calls: ["during", "later", "foreign"], accepts: "native" }) });
export declare function spawn<T extends Sendable>(job: owned<once<() => T> & Sendable>): Thread<T>;
