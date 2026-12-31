/** [lld]
 * Owns: Attach attributes to closed items and check C signatures.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../design.js";
import type { Origin } from "@core/storage/origin";
import type { CallSignature } from "@core/storage/signature";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { type mut } from "@platform/core";
import type { Layout } from "../layout/layout.js";
import { Mark } from "../tree/attribute.js";
import type { Tree } from "../tree/tree.js";
import type { Run } from "../tree/run.js";

export function compatible(program: Program, signature: CallSignature): boolean {
    design();
}

export function marks(
    tree: mut<Tree>,
    program: Program,
    layout: Layout,
    origin: Origin,
    type: TypeId | null,
): Run<Mark> {
    design();
}
