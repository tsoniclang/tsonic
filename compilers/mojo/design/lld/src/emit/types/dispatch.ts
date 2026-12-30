/** [lld]
 * Owns: Function and interface adapters over selected native alternatives.
 * Excludes: Searching for possible calls among emitted bodies.
 */

import { design } from "../../../design.js";
import type { CallSignature } from "@core/storage/signature";
import { type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Link } from "../frame/link.js";

export const countName = "count";
export const codeName = "code";
/** [lld] The call on a thread of its own, without the executor of a caller. */
export const launchName = "launch";

export function requirement(link: Link, type: TypeId, position: uint32): CallSignature {
    design();
}

/** [lld] A host closure with nonempty signature.captures owns exactly one environment. Take its typed record on the selected consuming end, including a record containing loans alone. A zero-capture alternative holds no object. */
export function writeDispatch(link: mut<Link>, type: TypeId): void {
    design();
}
