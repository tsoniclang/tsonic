/** [lld]
 * Owns: The storage and initializer of an authored local.
 * Assign an existing complete address to an exact borrowed declaration. Keep its selected observation, conversion and installation points.
 * When lending an exact stored union under lendInitial, retain the existing shared address on the local Rust binding. No permission is inferred from later uses.
 * Excludes: Deciding when a source can be lent, which belongs to selection.
 */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Declare } from "@core/bodies/statements";

/** [lld] Select localMode once for the declaration. Keep the initializer observation and delivery in the selected order, including when both arms lend an optional. */
export function writeDeclare(frame: mut<Frame>, page: Source, node: Declare<Use>): boolean {
    design();
}
