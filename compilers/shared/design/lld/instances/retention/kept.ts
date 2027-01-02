/** [lld]
 * Owns: The operations of a body that are left, and what each block then contains
 * Excludes: Deciding what is kept
 * Replace a prepared input’s live type on each walk, including a return to the full type. Carry the final answer with its renumbered input.
 * Record the narrower result type when a call needs a normal edge result conversion. Keep the original failure and cleanup edges on the invocation.
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Ways } from "../../core/bodies/ways.js";
import type { Body, WholeTest } from "../../core/bodies/body.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";

import type { TypeId } from "../../types/rows/type-rows.js";

export class Kept {
    /** [lld] Additional evidence for a supplier, independent of the flow at this place. */
    tests: List<WholeTest>;
    /** [lld] Save the truth of a decided type test even when its value disappears.
     * Clear it on a loop rewind. A folded numeric condition has no such entry. */
    answer(this: mut<Kept>, id: OperationId, yes: boolean): void {
        design();
    }
    answered(id: OperationId): boolean | null {
        design();
    }

    expanded: boolean;
    lists: List<IdList<OperationRow>>;
    count: uint32;

    constructor(operations: uint32) {
        design();
    }

    supply(this: mut<Kept>, position: uint32, type: TypeId | null, count: uint32): void {
        design();
    }
    supplied(position: uint32): TypeId | null {
        design();
    }

    /** [lld] Record a predicate's exact matched type, including never. A loop rewind discards its answers.
     * Substitute this type as the sole pattern when retaining the operation. */
    match(this: mut<Kept>, id: OperationId, type: TypeId): void {
        design();
    }
    matched(id: OperationId): TypeId | null {
        design();
    }
    hasMatches(): boolean {
        design();
    }

    /** [lld] Reserve the fork's position in its enclosing list. Record the answer and return the
     * selected block list. Keep the other block empty. Neither list implies that the test survives. */
    choose(this: mut<Kept>, id: OperationId, list: uint32, yes: boolean): uint32 {
        design();
    }

    /** [lld] Give the original decision width one when its Test survives. Preserve the recorded answer. */
    retainChoice(this: mut<Kept>, id: OperationId): void {
        design();
    }

    /** [lld] The final round's selected edge. Null means no decision here, including an unvisited fork. */
    chosen(id: OperationId): boolean | null {
        design();
    }

    /** [lld] Distinguish a visited but eliminated answer from a suffix that was never reached. */
    visited(id: OperationId): boolean {
        design();
    }

    has(id: OperationId): boolean {
        design();
    }

    convert(this: mut<Kept>, id: OperationId): void {
        design();
    }

    widen(this: mut<Kept>, id: OperationId, from: TypeId): void {
        design();
    }
    result(id: OperationId): TypeId | null {
        design();
    }
    width(id: OperationId): uint32 {
        design();
    }

    keep(this: mut<Kept>, id: OperationId, list: uint32): void {
        design();
    }

    drop(this: mut<Kept>, id: OperationId): void {
        design();
    }

    open(this: mut<Kept>, id: OperationId, blocks: uint32): uint32 {
        design();
    }

    /** [lld] Clear decisions with their lists. Subtract only rows with nonzero width. Keep the outer round intact. */
    rewind(this: mut<Kept>, first: uint32): void {
        design();
    }

    silence(this: mut<Kept>, id: OperationId): void {
        design();
    }
    handles(id: OperationId): boolean {
        design();
    }

    /** [lld] Retain the absence of a handler on the dropped owner and transfer nested decisions with its contents. */
    unwrap(this: mut<Kept>, id: OperationId, list: uint32): void {
        design();
    }

    /** [lld] Project path positions with the same widths as the links. No verification is inherited. */
    project(ways: Ways, into: mut<Ways>): void {
        design();
    }

    list(id: OperationId, part: uint32): uint32 {
        design();
    }
}

export function allOf(body: Body): Kept {
    design();
}
