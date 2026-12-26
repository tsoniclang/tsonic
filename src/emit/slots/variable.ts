import { isResult, type Slot } from "@core/storage/slot";
import { rootScope } from "@core/storage/marks";
import type { PassingMode } from "@types/rows/type-rows";
import { Variable } from "../../tree/routine.js";
import type { Type } from "../../tree/type.js";

export function mode(content: PassingMode): string {
    if (content.owned()) return "";
    return content.mutable() ? "ref " : "in ";
}

export function variable(slot: Slot, type: Type): Variable {
    const scope = isResult(slot) ? rootScope() : slot.scope;
    return new Variable(type, type.view ? "" : mode(slot.content), scope.position);
}
