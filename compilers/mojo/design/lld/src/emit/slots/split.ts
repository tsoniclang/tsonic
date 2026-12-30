/** [lld]
 * Owns: The places where a record is taken apart because one of its fields leaves for good.
 * Excludes: Records whose fields are filled again, records with a planned release, and pattern declarations.
 */

import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { StatementRef } from "@core/bodies/structure";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";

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

/** [lld] One walk over the statements and uses of the body. It numbers them in source order and records for each named owner with partial storage: its declaration, its last whole use, a store into a field, and the statements that contain a move of one field. A statement is chosen when no whole use stands in it or can follow it. Null without such an owner. */
export function splitsOf(body: SelectedBody): Splits | null {
    design();
}

/** [lld] Write `var a, b = record^.unpack()` for each record of this statement that Mojo follows, that has the consuming method and no planned release, and that is still whole. Give each field to the frame. */
export function splitRecords(reading: Reading, frame: mut<Frame>, statement: StatementRef): void {
    design();
}
