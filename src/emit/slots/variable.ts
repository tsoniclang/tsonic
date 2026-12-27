import { InputSlot, isResult, type Slot } from "@core/storage/slot";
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
    // A formal read still accepts an in argument. A local or captured
    // read of a scalar holds its bits and never points at an adapter result.
    if (type.scalar && slot.content.read() && !is<InputSlot>(slot.role)) return new Variable(type, "", scope.position);
    return parameter(type, slot.content, scope.position);
}

export function parameter(type: Type, access: PassingMode, scope: uint32): Variable {
    if (type.union && access.read()) return new Variable(new Type("UnionLoan"), "", scope);
    let slot = type;
    slot.borrowed = access.read() && type.keyword === "Binding";
    return new Variable(slot, type.view || slot.borrowed ? "" : mode(access), scope);
}
