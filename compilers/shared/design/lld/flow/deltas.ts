/** [lld]
 * Owns: What is different now from the facts at an earlier point, and whether two such differences are the same
 * Excludes: Joining
 */

import { design } from "../design.js";
import { PairIndex } from "../base/identity/pair-index.js";
import type { mut, uint32 } from "../platform/core.js";
import { type Facts } from "./facts.js";

export class Delta<K, V> {
    constructor(facts: Facts<K, V>, mark: uint32, outside: uint32) {
        design();
    }

    count(): uint32 {
        design();
    }

    holds(facts: Facts<K, V>, since: uint32): boolean {
        design();
    }

    matches(facts: Facts<K, V>, change: uint32, first: mut<PairIndex>): boolean {
        design();
    }

    same(other: Delta<K, V>): boolean {
        design();
    }

    apply(facts: mut<Facts<K, V>>): void {
        design();
    }
}

export function unchanged<K, V>(facts: Facts<K, V>, since: uint32, delta: Delta<K, V> | null): boolean {
    design();
}
