/** [lld]
 * Owns: Native function values for the supplied invocation.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { CallableConstant } from "@core/storage/constant";
import type { Forms } from "../types/typing.js";
import { type Invocation } from "@program/targets/control/bodies";
import { FunctionValue, TaskStart } from "../../tree/expression.js";

export function invocationEffect(forms: Forms, call: Invocation): TaskStart | boolean {
    design();
}

export function plain(forms: Forms, row: CallableConstant): FunctionValue {
    design();
}
