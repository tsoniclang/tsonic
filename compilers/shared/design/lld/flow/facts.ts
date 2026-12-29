/** [lld]
 * Owns: Sparse facts, undo marks, changes since a mark, and a log of all changes, also of those that were undone. For
 *   each key the operation after which nobody asks for it, if a walk has set one. The observation table indexes each
 *   body's dense point or comparison numbers directly, keeping an unreached number distinct from a reached one with no
 *   observations
 * Excludes: Meaning of a fact
 */

import { design } from "../design.js";
import { Id } from "../base/identity/id.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";

export function sameFact<V>(left: Id<V> | null, right: Id<V> | null): boolean {
    design();
}

export class Change<K, V> implements ImplicitlyCopyable {
    readonly key: Id<K>;
    readonly slot: uint32;
    readonly before: Id<V> | null;

    constructor(key: Id<K>, slot: uint32, before: Id<V> | null) {
        design();
    }
}

export class Facts<K, V> {
    constructor() {
        design();
    }

    mark(): uint32 {
        design();
    }
    changeAt(position: uint32): Change<K, V> {
        design();
    }

    logged(): uint32 {
        design();
    }
    loggedAt(position: uint32): Change<K, V> {
        design();
    }

    count(): uint32 {
        design();
    }
    keyAt(slot: uint32): Id<K> {
        design();
    }

    limit(this: mut<Facts<K, V>>, slot: uint32, end: uint32): void {
        design();
    }
    gone(slot: uint32, at: uint32): boolean {
        design();
    }

    get(key: Id<K>): Id<V> | null {
        design();
    }

    set(this: mut<Facts<K, V>>, key: Id<K>, value: Id<V> | null): void {
        design();
    }

    undo(this: mut<Facts<K, V>>, mark: uint32): void {
        design();
    }
}

export class Observations {
    constructor() {
        design();
    }

    reached(point: uint32): boolean {
        design();
    }

    enter(this: mut<Observations>, point: uint32): boolean {
        design();
    }

    observe(this: mut<Observations>, point: uint32, fact: uint32): boolean {
        design();
    }

    together(this: mut<Observations>, point: uint32, left: uint32, right: uint32): boolean {
        design();
    }

    observed(point: uint32, fact: uint32): boolean {
        design();
    }

    paired(point: uint32, left: uint32, right: uint32): boolean {
        design();
    }

    singleCount(point: uint32): uint32 {
        design();
    }
    singleAt(point: uint32, index: uint32): uint32 {
        design();
    }
    pairCount(point: uint32): uint32 {
        design();
    }
    leftAt(point: uint32, index: uint32): uint32 {
        design();
    }
    rightAt(point: uint32, index: uint32): uint32 {
        design();
    }
}
