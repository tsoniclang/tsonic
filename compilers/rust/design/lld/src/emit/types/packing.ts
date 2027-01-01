/** [lld]
 * An unpacked field with a mutable loan type supplies the same implicit reborrow as a typed parameter.
 * Owns: Physical field declarations and packed alignment.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import { type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { TypeId } from "@types/rows/type-rows";
import { type Expression, Initializer } from "../../tree/expression.js";
import { type Struct } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import type { Forms } from "./typing.js";

export function initializer(
    tree: mut<Tree>,
    forms: Forms,
    type: TypeId,
    field: uint32,
    value: Id<Expression>,
): Initializer {
    design();
}

export function packing(tree: mut<Tree>, program: Program, type: TypeId, row: mut<Struct>): Refusal | null {
    design();
}
