import { Sendable } from "lang:capabilities";
import { once } from "lang:ownership";
import { Unsafe } from "lang:unsafe";

export declare class Thread<T extends Sendable> implements Unsafe<Sendable> {
    join(this: owned<Thread<T>>): T;
}

export declare function spawn<T extends Sendable>(job: owned<once<() => T> & Sendable>): Thread<T>;
