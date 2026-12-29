/** [lld]
 * Owns: Function and interface adapters over selected native alternatives.
 * Excludes: Searching for possible calls among emitted bodies.
 */

import { design } from "../../../design.js";
import type { CallSignature } from "@core/storage/signature";
import { type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Link } from "../frame/link.js";

export const codeName = "code";

export function requirement(link: Link, type: TypeId, position: uint32): CallSignature {
    design();
}

export function writeDispatch(link: mut<Link>, type: TypeId): void {
    design();
}
