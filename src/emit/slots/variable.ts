import { isResult, type Slot } from "@core/storage/slot";
import { rootScope } from "@core/storage/marks";
import type { PassingMode } from "@types/rows/type-rows";
import { Variable } from "../../tree/routine.js";
import { Type } from "../../tree/type.js";

export function mode(content: PassingMode): string {
    if (content.owned()) return "";
    return content.mutable() ? "ref " : "in ";
}

export function variable(slot: Slot, type: Type): Variable {
    const scope = isResult(slot) ? rootScope() : slot.scope;
    return parameter(type, slot.content, scope.position);
}

export function parameter(type: Type, access: PassingMode, scope: uint32): Variable {
    if (type.union && access.read()) return new Variable(new Type("UnionLoan"), "", scope);
    let slot = type;
    slot.borrowed = access.read() && (type.keyword === "Binding" || type.keyword === "Fault");
    return new Variable(slot, type.view || slot.borrowed ? "" : mode(access), scope);
}
