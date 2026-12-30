/** [lld]
 * Owns: The members that are left at a place, as facts of `flow`, how they join, and which operation ends them
 * Excludes: The edges of a body, which other places a change reaches
 * Intersect each successor with its Division under the incoming place facts. Keep the complement on
 * the false edge, merging surviving members at the ordinary join. Do not import lexical assumptions
 * or recompute a condition.
 * For a supplied temporary follow its unique loan to the observed place or read the facts of the value itself.
 */

import { design } from "../design.js";
import type { Arena } from "../base/identity/arena.js";
import { IdList } from "../base/identity/list.js";
import type { BodyRows } from "../core/bodies/body.js";
import { type Constant } from "../core/storage/constant.js";
import { type Inputs } from "../core/bodies/inputs.js";
import type { Operation } from "../core/operations/operation.js";
import { type Place, type PlaceId } from "../core/storage/place.js";
import { type SlotId } from "../core/storage/slot.js";
import type { Reports } from "../diagnostics/reports.js";
import { Facts } from "../flow/facts.js";
import type { Merge } from "../flow/paths.js";
import { type Region, type RegionId } from "../flow/regions.js";
import type { Passage } from "../flow/routes.js";
import { type borrow, type mut, type uint32 } from "../platform/core.js";
import type { TypeId, TypeRow } from "../types/rows/type-rows.js";
import type { Question } from "./question.js";

export class Union<Q extends Question> implements Merge<Region, TypeRow>, Passage<Region, TypeRow> {
    constructor(question: mut<Q>, reports: mut<Reports>) {
        design();
    }

    admit(this: mut<Union<Q>>, work: uint32): boolean {
        design();
    }

    merge(this: mut<Union<Q>>, _key: RegionId, left: TypeId | null, right: TypeId | null): TypeId | null {
        design();
    }

    both(this: mut<Union<Q>>, _key: RegionId, path: TypeId, end: TypeId): TypeId {
        design();
    }
}

export class Members {
    private readonly rows: borrow<BodyRows, rows>;
    private readonly constants: borrow<Arena<Constant>, constants>;
    facts: Facts<Region, TypeRow>;
    written: IdList<Region>;
    begun: IdList<Place>;

    constructor(rows: BodyRows, constants: Arena<Constant>) {
        design();
    }

    watch(this: mut<Members>): void {
        design();
    }

    unwatch(this: mut<Members>): uint32 {
        design();
    }

    /** [lld] A dereference through a temporary names the place of the unique
     * loan delivered to it. Follow a chain of single writes through other
     * temporaries, including the acquisition of a switch subject. A local
     * binding or an ambiguous definition cannot stand for the source.
     */
    place<Q extends Question>(this: mut<Members>, question: mut<Q>, id: PlaceId, reports: mut<Reports>): RegionId {
        design();
    }

    supplied<Q extends Question>(
        this: mut<Members>,
        question: mut<Q>,
        slot: SlotId,
        reports: mut<Reports>,
    ): TypeId | null {
        design();
    }

    certain(region: RegionId): boolean {
        design();
    }

    refill<Q extends Question>(this: mut<Members>, question: Q, slot: SlotId, reports: mut<Reports>): void {
        design();
    }

    begins(this: mut<Members>, operation: Operation, inputs: Inputs): void {
        design();
    }

    change<Q extends Question>(
        this: mut<Members>,
        question: mut<Q>,
        operation: Operation,
        reports: mut<Reports>,
    ): void {
        design();
    }

    carried<Q extends Question>(
        this: mut<Members>,
        question: mut<Q>,
        operation: Operation,
        reports: mut<Reports>,
    ): TypeId | null {
        design();
    }

    install<Q extends Question>(
        this: mut<Members>,
        question: mut<Q>,
        operation: Operation,
        members: TypeId,
        reports: mut<Reports>,
    ): void {
        design();
    }
}
