import { type DeclarationId, spelling } from "../names/declaration.js";
import { typeParameterCount } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import type { Family } from "../names/symbol.js";
import { Error, type ImplicitlyCopyable, is, type uint32 } from "../platform/core.js";
import { CallableHeader } from "../signatures/publication.js";
import { type NumericOperator, operatorSlot, type SlotOperator } from "../syntax/operators.js";
import { ClassType, type TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import { BoundFamily, type Receiver } from "./interfaces.js";
import type { Context } from "./context.js";

export class Candidate implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly receiver: Receiver | null;

    constructor(declaration: DeclarationId, receiver: Receiver | null) {
        this.declaration = declaration;
        this.receiver = receiver;
    }

    equivalent(other: Candidate): boolean {
        if (!this.declaration.same(other.declaration)) return false;
        const left = this.receiver;
        const right = other.receiver;
        if (left === null || right === null || left.requirement === null || right.requirement === null) return false;
        return left.requirement.signature.same(right.requirement.signature);
    }
}

// The candidates of a call, in the order in which a failure is explained.
export class Overloads implements ImplicitlyCopyable {
    private readonly first: Family | BoundFamily;
    private readonly second: Family | null;

    constructor(first: Family | BoundFamily, second: Family | null) {
        this.first = first;
        this.second = second;
    }

    count(): uint32 {
        const first = this.first;
        if (is<BoundFamily>(first)) return first.count();
        const second = this.second;
        return second === null ? first.count() : first.count() + second.count();
    }

    choice(bindings: Bindings, rows: TypedRows, position: uint32): Candidate {
        const first = this.first;
        if (!is<BoundFamily>(first)) return new Candidate(this.at(bindings, position), null);
        const receiver = first.at(rows.requirements, position);
        if (receiver.requirement === null) throw new Error("Expected a required member");
        return new Candidate(receiver.requirement.member, receiver);
    }

    // The first function of a written name. Null for the member of a bound.
    declared(): DeclarationId | null {
        const first = this.first;
        return is<BoundFamily>(first) ? null : first.first;
    }

    at(bindings: Bindings, position: uint32): DeclarationId {
        const first = this.first;
        if (is<BoundFamily>(first)) throw new Error("Expected an ordinary family");
        const count = first.count();
        if (position < count) return bindings.overload(first, position);
        const second = this.second;
        if (second === null) throw new Error("Missing candidate");
        return bindings.overload(second, position - count);
    }
}

// Something with the name of this function that the target has left out.
export function leftOut(bindings: Bindings, declaration: DeclarationId): uint32 | null {
    const syntax = bindings.syntax();
    if (syntax.items.omissionCount() === 0 || bindings.parent(declaration) !== null) return null;
    const file = syntax.fileOf(bindings.definition(declaration));
    return syntax.items.left(file.parsed.unit().key(), spelling(syntax, bindings.nameNode(declaration)));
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
