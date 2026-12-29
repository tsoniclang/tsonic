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
