/** [lld]
 * Owns: Taking a record apart before one of its fields leaves for good.
 * Excludes: The place of the split, which `selection/splits` decides, and pattern declarations.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { StatementRef } from "@core/bodies/structure";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";

/** [lld] Write `var a, b = record^.unpack()` for each record of this statement that Mojo follows, that has the consuming method and no planned release, and that is still whole. Give each field to the frame. */
export function splitRecords(reading: Reading, frame: mut<Frame>, statement: StatementRef): void {
    design();
}
