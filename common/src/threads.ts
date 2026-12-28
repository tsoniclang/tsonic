import { Sendable } from "lang:capabilities";
import { once } from "lang:ownership";

export { Thread, spawn } from "platform:threads";

export declare function pooled<T extends Sendable>(job: owned<once<() => T> & Sendable>): Task<T>;
