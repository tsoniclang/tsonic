/** [lld]
 * Owns: The closed set of whole function suppliers at a thread transfer.
 * Excludes: Checking captures or deciding thread capability.
 */
import { design } from "../../design.js";
import type { BodyRows } from "../../core/bodies/body.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { List } from "../../platform/list.js";
import type { ProgramRows } from "../rows/program.js";
import type { FunctionSource } from "../rows/function-source.js";

/** [lld]
 * For thread transfer, follow all whole writes using visitFills and
 * functionInput. Visit each slot once, keeping original inputs and captures
 * alongside replacements. Stop at each qualified slot. Return the failing
 * operation for an unknown write or alias, null for an unknown constant
 * or no origin, otherwise all proven origins. The body is already checked
 * for initialization. Each local chain starts with a supplied value.
 */
export function functionSources(
    program: ProgramRows,
    rows: BodyRows,
    value: Taken,
    known: (slot: SlotId) => boolean,
): List<FunctionSource> | OperationId | null {
    design();
}
