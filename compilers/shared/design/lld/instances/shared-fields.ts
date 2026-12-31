/** [lld]
 * Owns: positions of shared steps in an instance
 */

import { design } from "../design.js";
import type { Field, SharedField } from "../core/bodies/expressions.js";
import type { BodyRows } from "../core/bodies/body.js";
import { FieldStep, SharedStep } from "../core/storage/place.js";
import { type borrow, type mut, type uint32 } from "../platform/core.js";
import type { Types } from "../types/formation/formation.js";
import type { TypeId } from "../types/rows/type-rows.js";

export interface Shapes {
    field(type: TypeId, name: string, content: TypeId): uint32 | null;
}

export class SharedFields {
    readonly types: borrow<Types, types>;

    constructor(types: Types, shapes: Shapes) {
        design();
    }

    /**
     * [lld] One rule for typed projections and proof steps. Given the substituted member types, expand closed
     * unions in member order, keep the first occurrence of each type and resolve its selected position.
     * A single layout yields Field. Otherwise keep the spelling, projected type and exact Member alternatives
     * in SharedField. If any alternative supplies the field, return only
     * those that supply it. An absent arm of a nullable record contributes
     * no position. If none supply it, retain the missing positions for an
     * unreachable closed test, never a concrete location.
     */
    field(row: SharedField, parent: TypeId | null): Field | SharedField {
        design();
    }

    /** [lld]
     * Use the identical selected members in the place proof. Every member
     * of an actual place needs a position. A missing-only answer cannot
     * supply one.
     */
    step(row: SharedStep, parent: TypeId | null, rows: mut<BodyRows>): FieldStep | SharedStep {
        design();
    }
}
