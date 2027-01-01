/** [lld]
 * Use the same receiver mutability as direct cleanup. Matching a consumed enum requires no mutable receiver.
 * Owns: Iterative release of structs and enums.
 * Use the applied release owner in both headers of a recursive release.
 * The queued step implements the exact receiver of the retained end.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../../design.js";
import { type mut } from "@platform/core";
import type { Cleanup, Descent, Enumeration, StructEnd } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import type { Writer } from "../writer.js";

export function structureStep(out: mut<Writer>, tree: Tree, row: StructEnd, cleanup: Cleanup): void {
    design();
}

export function cleanupBody(out: mut<Writer>, tree: Tree, cleanup: Cleanup): void {
    design();
}

export function enumStep(out: mut<Writer>, tree: Tree, row: Enumeration): void {
    design();
}

export function descent(out: mut<Writer>, tree: Tree, name: string, row: Descent): void {
    design();
}
