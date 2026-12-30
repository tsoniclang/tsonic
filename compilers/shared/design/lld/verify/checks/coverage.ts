/** [lld]
 * Owns: Check the well-formedness and evidence of a candidate body, including each departure and crossing
 * A closed body must not retain an association between an input and an inference binder.
 * Excludes: Production of the evidence
 */

import { design } from "../../design.js";
import type { BodyRows } from "../../core/bodies/body.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Block } from "../../core/storage/block.js";
import { type uint32 } from "../../platform/core.js";
import { type ConditionFacts } from "../places/conditions.js";
import type { ReplayDuties } from "./occupancy.js";

export interface ClosedOperations {
    values(): uint32;
    matches(id: OperationId): boolean;
}

export function validTree(rows: BodyRows, root: Block): boolean {
    design();
}

export function validOperands(rows: BodyRows): boolean {
    design();
}

/** [lld]
 * Check rows, operands, departures and evidence before following any links.
 * For a closed candidate also require validPoints. An open template cannot
 * discharge that check for a relocated body.
 */
export function validateBody(checked: Verified, closed: ClosedOperations | null): boolean {
    design();
}

export function validateDuties(code: Verified, duties: ReplayDuties, closed: ConditionFacts, narrow: boolean): boolean {
    design();
}
