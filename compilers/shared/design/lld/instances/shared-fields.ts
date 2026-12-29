/** [lld]
 * Owns: positions of shared steps, and the arms of a `has` in an instance
 */

import { design } from "../design.js";
import { IdList } from "../base/identity/list.js";
import type { Field, SharedField } from "../core/bodies/expressions.js";
import type { BodyRows } from "../core/bodies/body.js";
import { FieldStep, SharedStep } from "../core/storage/place.js";
import { type borrow, type mut, type uint32 } from "../platform/core.js";
import type { Types } from "../types/formation/formation.js";
import type { TypeId, TypeRow } from "../types/rows/type-rows.js";

export interface Shapes {
    field(type: TypeId, name: string, content: TypeId): uint32 | null;
    fits(type: TypeId, shape: TypeId): boolean;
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
     * in SharedField. Preserve the absence of a physical field without inventing a position.
     */
    field(row: SharedField, parent: TypeId | null): Field | SharedField {
        design();
    }

    /** [lld] Use field for the same member decision, then store its result in the place's proof representation. */
    step(row: SharedStep, parent: TypeId | null, rows: mut<BodyRows>): FieldStep | SharedStep {
        design();
    }

    arms(type: TypeId, shape: TypeId): IdList<TypeRow> {
        design();
    }
}
