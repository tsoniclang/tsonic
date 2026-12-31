/** [lld]
 * Owns the query for whole places supplying one closed borrowed field.
 * Use the selected loan graph. A target owns the physical representation.
 */
import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Id } from "../../../base/identity/id.js";
import type { ModuleConstantId } from "../../../core/storage/key.js";
import type { Field } from "../../../core/storage/layout.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { ImplicitlyCopyable, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { LentField } from "../../loans/flow.js";
import type { Program } from "../../rows/program.js";
import type { Facts } from "./facts.js";

/** [lld] A whole owned slot in one selected body. */
export class LentSlot implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly slot: SlotId;

    constructor(body: uint32, slot: SlotId) {
        design();
    }
}

export type WholeSupplier = LentSlot | ModuleConstantId | LentField;

/** [lld] A known supplier never cancels a projected or unknown alternative. */
export class FieldSuppliers {
    whole: List<WholeSupplier>;
    projected: boolean;
    unresolved: boolean;

    constructor() {
        design();
    }
}

/** [lld]
 * Answer each closed borrowed field in request order. Keep mutable
 * traversal storage private to this query and reuse it across fields.
 * One batch scans the program once for entry inputs and fields from
 * outside. Each requested field then costs only its incoming subgraph
 * and its answers. An empty request needs no program scan.
 * Visit each incoming node once per field. Follow same-loan edges and
 * exact reborrows. Stop at an owned whole root or terminal field,
 * a projected part, or missing evidence. A cycle alone proves nothing.
 */
export function fieldSuppliers(program: Program, selected: Facts, fields: List<Id<Field>>): List<FieldSuppliers> {
    design();
}

/** [lld] Return one mark per loan node, one for the outside node, each entry input and every field provided by outside code. */
export function loanBoundaries(program: Program, selected: Facts): Uint32Vector {
    design();
}
