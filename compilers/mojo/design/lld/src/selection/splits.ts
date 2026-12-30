/** [lld]
 * Owns: The statements before which a record is taken apart because one of its fields leaves for good.
 * Excludes: The native form of the split and the choice of the records that Mojo follows.
 */

import { design } from "../../design.js";
import type { uint32 } from "@platform/core";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { StatementRef } from "@core/bodies/structure";
import type { Order } from "./order.js";

/** [lld] For each statement the records that are taken apart before it. */
export class Splits {
    /** [lld] The number of records of all statements. */
    count(): uint32 {
        design();
    }
    /** [lld] The binding of a row if the row belongs to this statement, or null. */
    at(row: uint32, statement: StatementRef): uint32 | null {
        design();
    }
}

/** [lld] For each named owner with partial storage whose fields no store writes: the statements that contain a move of one field. A statement is chosen when no whole use stands in it or can follow it. Null without such an owner. */
export function splitsOf(body: SelectedBody, order: Order): Splits | null {
    design();
}
