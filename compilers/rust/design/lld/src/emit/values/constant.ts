import type { OutputModules } from "../../selection/modules.js";
/** [lld]
 * Owns: Constants in place and of a module.
 * Initialize the zero-sized marker of a generic constant.
 * Name a borrowed constant from its contents or storage kind and reuse the same item on subsequent reads.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { design } from "../../../design.js";
import { type Refusal } from "@program/targets/refusal";
import { type Expression } from "../../tree/expression.js";
import { type Forms } from "../types/typing.js";
import { Id } from "@base/identity/id";

import { FilledConstant, type ConstantId } from "@core/storage/constant";
import { type mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Tree } from "../../tree/tree.js";

export function constant(tree: mut<Tree>, forms: Forms, id: ConstantId): Id<Expression> | null {
    design();
}

export function zeros(tree: mut<Tree>, forms: Forms, type: TypeId, row: FilledConstant | null): Id<Expression> | null {
    design();
}

/** [lld] Publish the lazy flag when storing each named constant. Do not scan finished items. */
export function globals(
    tree: mut<Tree>,
    program: Program,
    layout: mut<Layout>,
    modules: mut<OutputModules>,
): Refusal | null {
    design();
}

export function stable(tree: mut<Tree>, forms: Forms, id: ConstantId): Id<Expression> | null {
    design();
}
