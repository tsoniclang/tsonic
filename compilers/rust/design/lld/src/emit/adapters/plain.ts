/** [lld]
 * Owns: Native function values for the supplied invocation.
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

export function plain(forms: Forms, type: TypeId, target: InstanceId | ExternalId): FunctionValue {
    design();
}
