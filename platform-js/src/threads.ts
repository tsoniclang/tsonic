import { Sendable } from "lang:capabilities";
import { once } from "lang:ownership";

export declare class Thread<T extends Sendable> {
    join(this: owned<Thread<T>>): T;
}

export declare function spawn<T extends Sendable>(job: owned<once<() => T> & Sendable>): Thread<T>;
