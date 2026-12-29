/** [lld]
 * Owns: The methods that a type with a capability relies on, for the type arguments that need one
 * Excludes: What a method does
 */

import { design } from "../../design.js";
import { InstanceKey } from "../../core/storage/key.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { Layouts } from "../types/layouts.js";

export function reliedMethods(
    bindings: Bindings,
    headers: Headers,
    layouts: Layouts,
    type: TypeId,
    send: boolean,
): List<InstanceKey> {
    design();
}
