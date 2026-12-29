/** [lld]
 * Owns: Inclusive last uses of a reaching grant on each matched path, in terms of published starts
 * Excludes: Deciding whether a loan is usable
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Facts } from "../../core/bodies/verified.js";
import type { Start, StartId } from "../../core/bodies/release.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import { type Points } from "../state/recording.js";

class Adjacency {
    constructor() {
        design();
    }

    add(this: mut<Adjacency>, point: uint32, item: uint32): void {
        design();
    }

    first(point: uint32): uint32 {
        design();
    }
    after(link: uint32): uint32 {
        design();
    }
    item(link: uint32): uint32 {
        design();
    }
}

class Edges {
    out: Adjacency;

    constructor() {
        design();
    }

    start(this: mut<Edges>, at: uint32, id: StartId): void {
        design();
    }

    index(this: mut<Edges>, points: Points): void {
        design();
    }

    prepare(this: mut<Edges>, points: Points, reads: PairIndex, first: uint32, grant: uint32): void {
        design();
    }

    done(point: uint32, last: uint32): boolean {
        design();
    }

    name(facts: Facts, point: uint32, route: uint32): uint32 {
        design();
    }
}

class Search {
    constructor() {
        design();
    }

    reset(this: mut<Search>, first: uint32, grant: uint32): void {
        design();
    }

    run(this: mut<Search>, graph: Edges, points: Points, facts: Facts, reads: PairIndex): void {
        design();
    }

    append(found: mut<IdList<Start>>, seen: mut<PairIndex>): void {
        design();
    }
}

export class Limits {
    constructor() {
        design();
    }

    start(this: mut<Limits>, point: uint32, id: StartId): void {
        design();
    }

    use(this: mut<Limits>, grant: OperationId | null, point: uint32): void {
        design();
    }

    find(this: mut<Limits>, points: Points, facts: Facts, grant: OperationId | null, at: uint32): borrow<Search, this> {
        design();
    }
}
