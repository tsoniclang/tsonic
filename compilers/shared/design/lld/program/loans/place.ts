/** [lld]
 * Owns: the loan at which a place begins, and the loan that a place holds
 */

import { design } from "../../design.js";
import type { Id } from "../../base/identity/id.js";
import type { Field } from "../../core/storage/layout.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { type PlaceId } from "../../core/storage/place.js";
import { type borrow, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { LoanNodes } from "./nodes.js";
import type { Program } from "../rows/program.js";

export class PlaceStart implements ImplicitlyCopyable {
    readonly node: uint32;
    readonly lent: boolean;
    readonly rest: uint32;
    readonly crosses: boolean;
    readonly whole: boolean;

    constructor(node: uint32, lent: boolean, rest: uint32, crosses: boolean, whole: boolean) {
        design();
    }
}

/** [lld] The last owned field of a place, identified in the layout of its immediate enclosing type. */
export class LentField implements ImplicitlyCopyable {
    readonly owner: TypeId;
    readonly field: Id<Field>;

    constructor(owner: TypeId, field: Id<Field>) {
        design();
    }
}

export class LoanPlaces {
    private readonly program: borrow<Program, program>;
    private readonly nodes: borrow<LoanNodes, nodes>;
    readonly rows: borrow<BodyRows, rows>;
    readonly body: uint32;

    constructor(program: Program, nodes: LoanNodes, rows: BodyRows, body: uint32) {
        design();
    }

    /** [lld] Return the exact owned field for a terminal named field step. No prefix, element, shared field or union arm stands for that field. */
    terminalField(id: PlaceId): LentField | null {
        design();
    }

    start(id: PlaceId): PlaceStart {
        design();
    }

    held(id: PlaceId): uint32 | null {
        design();
    }
}
