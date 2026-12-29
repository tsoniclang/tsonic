/** [lld]
 * Owns: Fork, the two answers of a condition, join of continuing paths, collection of exits and loop rounds. A path
 *   after the first one costs what has changed in the log since the last one, or the changes in force and the known
 *   keys if these are fewer. A join after an operation leaves out the keys that end inside it
 * Excludes: Core operations
 */

import { design } from "../design.js";
import { Id } from "../base/identity/id.js";
import { type mut, type uint32 } from "../platform/core.js";
import { type Facts } from "./facts.js";

export interface Merge<K, V> {
    merge(this: mut<this>, key: Id<K>, left: Id<V> | null, right: Id<V> | null): Id<V> | null;
}

export class Paths<K, V> {
    readonly mark: uint32;
    outside: uint32;

    constructor(mark: uint32) {
        design();
    }

    reachable(): boolean {
        design();
    }

    count(): uint32 {
        design();
    }
    key(position: uint32): Id<K> {
        design();
    }
    value(position: uint32): Id<V> | null {
        design();
    }

    cost(facts: Facts<K, V>): uint32 {
        design();
    }

    collect<R extends Merge<K, V>>(this: mut<Paths<K, V>>, facts: Facts<K, V>, rule: mut<R>): boolean {
        design();
    }

    resume(facts: mut<Facts<K, V>>): boolean {
        design();
    }
}

export class Fork<K, V> {
    yes: Paths<K, V>;
    no: Paths<K, V>;

    constructor(mark: uint32) {
        design();
    }

    reverse(this: mut<Fork<K, V>>): void {
        design();
    }

    enter(facts: mut<Facts<K, V>>, positive: boolean): boolean {
        design();
    }
}

export function pathsOutside<K, V>(mark: uint32, position: uint32): Paths<K, V> {
    design();
}
