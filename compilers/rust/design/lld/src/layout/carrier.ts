/** [lld]
 * Owns: Typed block, cell and atomic representations.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import { type Carrier } from "@types/rows/carrier";
import { type mut } from "@platform/core";
import type { Kind } from "@types/domains/domains";
import type { Tree } from "../tree/tree.js";
import { Type } from "../tree/type.js";

export function representation(
    tree: mut<Tree>,
    row: Carrier,
    kind: Kind,
    element: Type,
    address: boolean,
): Type | null {
    design();
}
