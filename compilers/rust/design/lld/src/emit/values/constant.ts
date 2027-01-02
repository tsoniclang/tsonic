import type { OutputModules } from "../../selection/modules.js";
/** [lld]
 * Resolve a computed expression through its associated constant with all its free arguments in order.
 * At a selected use read a closed id from the program or an open number
 * from its declared domain. Read a static binder in the enclosing routine
 * or its owner. Restore the source integer width when reading a Rust extent.
 * Use the same translation for expression, place, bound and end operands.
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
import type { SymbolicLiteral } from "@program/targets/control/events";
import type { Source } from "../frame/source.js";
import type { Tree } from "../../tree/tree.js";

/** [lld] Read the checked constant or the open term of the current body. */
export function constantInput(tree: mut<Tree>, page: Source, id: ConstantId | SymbolicLiteral): Id<Expression> | null {
    design();
}

/** [lld] Keep a borrowed text constant as a static slice. An actual String field makes its enclosing static require lazy initialization. */
export function constant(tree: mut<Tree>, forms: Forms, id: ConstantId): Id<Expression> | null {
    design();
}

export function zeros(tree: mut<Tree>, forms: Forms, type: TypeId, row: FilledConstant | null): Id<Expression> | null {
    design();
}

/** [lld] Store top-level literal text as a static str. Propagate lazy initialization from String fields. Publish the lazy flag when storing each named constant. Do not scan finished items. */
export function globals(
    tree: mut<Tree>,
    program: Program,
    layout: mut<Layout>,
    modules: mut<OutputModules>,
): Refusal | null {
    design();
}

/** [lld] Give an anonymous constant one static home per module. Reuse the immutable global expression, including its initialization mode and reference kind, for every loan of the same constant. */
export function stable(tree: mut<Tree>, forms: Forms, id: ConstantId): Id<Expression> | null {
    design();
}
