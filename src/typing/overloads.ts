import type { DeclarationId } from "../names/declaration.js";
import { typeParameterCount } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import type { Family } from "../names/symbol.js";
import { Error, type ImplicitlyCopyable, is, type uint32 } from "../platform/core.js";
import { CallableHeader } from "../signatures/publication.js";
import { type NumericOperator, operatorSlot, type SlotOperator } from "../syntax/operators.js";
import { ClassType, type TypeId } from "../types/type-rows.js";
import type { Context } from "./context.js";

// The candidates of a call, in the order in which a failure is explained.
export class Overloads implements ImplicitlyCopyable {
    private readonly first: Family;
    private readonly second: Family | null;

    constructor(first: Family, second: Family | null) {
        this.first = first;
        this.second = second;
    }

    count(): uint32 {
        const second = this.second;
        return second === null ? this.first.count() : this.first.count() + second.count();
    }

    at(bindings: Bindings, position: uint32): DeclarationId {
        const count = this.first.count();
        if (position < count) return bindings.overload(this.first, position);
        const second = this.second;
        if (second === null) throw new Error("Missing candidate");
        return bindings.overload(second, position - count);
    }
}

function declared(context: Context, slot: SlotOperator, type: TypeId | null): Family | null {
    if (type === null) return null;
    const shape = context.headers.types().at(type).shape;
    return is<ClassType>(shape) ? context.bindings.operatorFamily(shape.declaration, slot) : null;
}

// Null if no class of an operand declares the operator. An operand without a type is not known yet.
export function operatorOverloads(context: Context, operator: NumericOperator | null, left: TypeId | null,
    right: TypeId | null): Overloads | null {
    const slot = operatorSlot(operator);
    if (slot === null) return null;
    const first = declared(context, slot, left);
    const second = declared(context, slot, right);
    if (first === null) return second === null ? null : new Overloads(second, null);
    const shared = second !== null && second.first.same(first.first);
    return new Overloads(first, shared ? null : second);
}

// What a literal at this position is, if nothing else has to be known for it.
export function fixedInput(context: Context, overloads: Overloads, position: uint32): TypeId | null {
    if (overloads.count() !== 1) return null;
    const only = overloads.at(context.bindings, 0);
    const header = context.headers.at(only);
    if (!is<CallableHeader>(header)) return null;
    if (typeParameterCount(context.bindings.syntax(), context.bindings.definition(only)) !== 0) return null;
    return context.headers.types().parameterType(header.signature, position);
}
