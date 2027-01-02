/** [lld] Retain the expression of each move for its direct containing statement. Unpack a nested parent once there even if the operands are conditional. A larger enclosing site only unpacks the root. A later whole replacement may refresh the split homes if no following use needs the whole. */
/** [lld] A move that is followed by a refill of that same field needs no split. A sibling refill leaves the split in force. Do not lift a split across a whole replacement. In a loop whose tail replaces the owner, split in the iteration and leave the replacement on the original binding. */
/** [lld]
 * Owns: The statements before which a record is taken apart because one of its fields leaves for good.
 * Excludes: The native form of the split and the choice of the records that Mojo follows.
 */

import { design } from "../../../design.js";
import type { mut, owned, uint32 } from "@platform/core";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { BindingRef, StatementRef } from "@core/bodies/structure";
import type { Order } from "./order.js";

/** [lld] For each statement the records that are taken apart before it. */
export class Splits {
    constructor(statements: owned<Uint32Vector>, bindings: owned<Uint32Vector>, paths: owned<Uint32Vector>) {
        design();
    }
    /** [lld] For a direct field move, the expression whose path may need nested homes. */
    path(row: uint32): uint32 | null {
        design();
    }
    /** [lld] The number of records of all statements. */
    count(): uint32 {
        design();
    }
    /** [lld] The binding of a row if the row belongs to this statement, or null. */
    at(row: uint32, statement: StatementRef): uint32 | null {
        design();
    }
}

/** [lld] The records of which some fields are there on some ways only, so that a flag of the cleanup decides about their ends. Filled by guardFlagged. */
export class Loose {
    constructor() {
        design();
    }
    /** [lld] A flag decides about the end of this field. */
    field(this: mut<Loose>, root: BindingRef, field: uint32): void {
        design();
    }
    /** [lld] Flags decide about the end of the whole record. */
    record(this: mut<Loose>, root: BindingRef): void {
        design();
    }
    /** [lld] Whether the field of the binding at this position has a flag. */
    holds(root: uint32, field: uint32): boolean {
        design();
    }
    /** [lld] Whether the record or one of its fields has a flag. */
    any(root: uint32): boolean {
        design();
    }
}

/** [lld] For each owner with partial storage, including an unnamed result, whose fields no store restores: the statements that contain a move of a field at any depth. A replacement of the entire owner does not restore a field of the previous value. A statement is chosen when no whole use stands in it or can follow it. Null without such an owner. */
export function splitsOf(body: SelectedBody, walk: Order, loose: Loose): Splits | null {
    design();
}
