/** [lld]
 * Owns: Native function values for the supplied invocation.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import type { SelectedBody } from "@program/targets/control/bodies";
import { design } from "../../../design.js";
import type { CallableConstant } from "@core/storage/constant";
import type { Forms } from "../types/typing.js";

import { FunctionValue, TaskStart } from "../../tree/expression.js";

export function invocationEffect(forms: Forms, body: SelectedBody): TaskStart | boolean {
    design();
}

export function plain(forms: Forms, row: CallableConstant): FunctionValue {
    design();
}
