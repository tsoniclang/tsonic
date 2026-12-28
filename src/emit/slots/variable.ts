import { scalarInput } from "../../layout/loan.js";
import type { ResultBinding } from "@types/rows/origins";
import { InputSlot, isResult, type Slot } from "@core/storage/slot";
import { rootScope } from "@core/storage/marks";
import type { PassingMode } from "@types/rows/type-rows";
import { Variable } from "../../tree/routine.js";
import { Type } from "../../tree/type.js";

export function mode(content: PassingMode): string {
    if (content.owned()) return "";
    return content.mutable() ? "ref " : "in ";
}

export function variable(slot: Slot, type: Type, origins: ResultBinding, receiver: boolean): Variable {
    const scope = isResult(slot) ? rootScope() : slot.scope;
    const role = slot.role;
    const bits = is<InputSlot>(role) ? scalarInput(type, origins, receiver, role.position) : type.scalar;
    return parameter(type, slot.content, scope.position, bits);
}

export function parameter(type: Type, access: PassingMode, scope: uint32, bits: boolean): Variable {
    if (type.union && access.read()) return new Variable(new Type("UnionLoan"), "", scope);
    let slot = type;
    slot.writableView = type.view && access.mutable();
    slot.borrowed = access.read() && type.keyword === "Binding";
    const value = type.view || slot.borrowed || (access.read() && bits);
    return new Variable(slot, value ? "" : mode(access), scope);
}
