/** [lld]
 * Owns: What the walk asks about the closed types: the answer of a test, a constant, the name of a field, the union of
 *   two entries
 * Excludes: Answering it
 * Division contains the exact surviving yes and no types after a test. A null side is unreachable. A
 * closed two-sided split uses existing tag control. Text may answer a static query but never supplies
 * truth or an extent.
 */

import { design } from "../design.js";
import type { BodyRows } from "../core/bodies/body.js";
import type { OperationId } from "../core/operations/operation.js";
import type { Reports } from "../diagnostics/reports.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../platform/core.js";
import type { TypeId } from "../types/rows/type-rows.js";
import type { Scalar } from "../types/domains/value.js";

export const unwritten: uint32 = 0;
export const surelyTrue: uint32 = 1;
export const surelyFalse: uint32 = 2;
export const undecided: uint32 = 3;

export function truthOf(value: Scalar): uint32 {
    design();
}

export class Division implements ImplicitlyCopyable {
    readonly truth: uint32;
    readonly yes: TypeId | null;
    readonly no: TypeId | null;

    constructor(truth: uint32, yes: TypeId | null, no: TypeId | null) {
        design();
    }
}

export interface Question {
    closed(): boolean;
    test(this: mut<this>, rows: BodyRows, id: OperationId, left: TypeId | null, reports: mut<Reports>): Division | null;
    term(this: mut<this>, term: TypeId, reports: mut<Reports>): Scalar | string | null;
    field(type: TypeId, position: uint32): string;
    single(this: mut<this>, type: TypeId, reports: mut<Reports>): boolean;
    close(this: mut<this>, type: TypeId, reports: mut<Reports>): TypeId | null;
    union(this: mut<this>, left: TypeId, right: TypeId, reports: mut<Reports>): TypeId | null;
    common(this: mut<this>, path: TypeId, end: TypeId, reports: mut<Reports>): TypeId;
    admit(work: uint32, reports: mut<Reports>): boolean;
}
