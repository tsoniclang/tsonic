import { type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import { kindAbsence, kindUnion } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import type { TypeId } from "../types/type-rows.js";
import { addToList, clearList, popFromList, removeFromList, reserveList, type ResourceOperation, resizeList } from "./expressions.js";

function absent(types: Types, type: TypeId): boolean {
    if (!types.kind(type).same(kindUnion)) return types.kind(type).same(kindAbsence);
    for (let position: uint32 = 0; position < types.alternativeCount(type); position += 1) {
        if (types.kind(types.alternative(type, position)).same(kindAbsence)) return true;
    }
    return false;
}

// The operation of a list with this name. `pop` would give `null` for two reasons if an element can be `null`.
export function listOperation(types: Types, type: TypeId, name: string): ResourceOperation | null {
    if (name === "add") return addToList;
    if (name === "pop") return absent(types, types.argument(type, 0)) ? null : popFromList;
    if (name === "remove") return removeFromList;
    if (name === "clear") return clearList;
    if (name === "reserve") return reserveList;
    return name === "resize" ? resizeList : null;
}

// What an operation of a list takes besides the list.
export class ListInputs implements ImplicitlyCopyable {
    // Whether the first input is a number, and whether the last one is an element.
    readonly number: boolean;
    readonly element: boolean;

    private constructor(number: boolean, element: boolean) {
        this.number = number;
        this.element = element;
    }

    static of(operation: ResourceOperation): ListInputs {
        const resized = operation.same(resizeList);
        const number = resized || operation.same(removeFromList) || operation.same(reserveList);
        return new ListInputs(number, resized || operation.same(addToList));
    }

    count(): uint32 {
        if (!this.number && !this.element) return 0;
        return this.number && this.element ? 2 : 1;
    }
}
