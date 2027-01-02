import type { Tree } from "../../tree/tree.js";
import type { mut } from "@platform/core";
import type { Arity } from "../../tree/type.js";
/** [lld]
 * Owns: Native function values for the supplied invocation.
 * A function or trait adapter calls the written routine, whose result convention can be fallible for a total closed application. Task input and end policy still come from the selected application.
 * Use the same native bridge at a function value as at a direct invocation.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import { type SelectedBody } from "@program/targets/control/bodies";
import type { ExternalId, InstanceId } from "@core/storage/key";
import type { TypeId } from "@types/rows/type-rows";
import type { Forms } from "../types/typing.js";
import { FunctionValue, TaskStart } from "../../tree/expression.js";

export function invocationEffect(forms: Forms, body: SelectedBody): TaskStart | boolean {
    design();
}

/** [lld] Match the generated adapter's caller input when a function value names a provider. */
export function plain(tree: mut<Tree>, forms: Forms, type: TypeId, target: InstanceId | ExternalId): FunctionValue {
    design();
}

/** [lld] Adapt the pointer's borrowed scalar arguments to the provider's direct values.
 * The last executor input remains separate. Leave matching pointers as function items. */
export function pointerArity(tree: mut<Tree>, forms: Forms, type: TypeId, arity: Arity): Arity {
    design();
}
