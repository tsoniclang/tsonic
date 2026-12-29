/** [lld]
 * Owns: Native function values for the supplied invocation.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { CallableConstant } from "@core/storage/constant";
import type { Forms } from "../types/typing.js";
import { Instance, type Closure } from "@core/bodies/function";
import { type uint32 } from "@platform/core";
import { FunctionValue, TaskStart } from "../../tree/expression.js";

export function invocationEffect(forms: Forms, body: Instance | Closure, number: uint32): TaskStart | boolean {
    design();
}

export function plain(forms: Forms, row: CallableConstant): FunctionValue {
    design();
}
