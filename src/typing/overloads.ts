import { type DeclarationId, spelling } from "../names/declaration.js";
import { typeParameterCount } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import type { Family } from "../names/symbol.js";
import { Error, type ImplicitlyCopyable, is, type uint32 } from "../platform/core.js";
import { CallableHeader } from "../signatures/publication.js";
import { memberName } from "../source/items.js";
import { type NumericOperator, operatorSlot, type SlotOperator } from "../syntax/operators.js";
import { ClassType, type TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import { BoundFamily, type Receiver } from "./interfaces.js";
import type { Context } from "./context.js";

export class Candidate implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly receiver: Receiver | null;
    // The type of a new value.
    readonly constructed: TypeId | null;

    constructor(declaration: DeclarationId, receiver: Receiver | null, constructed: TypeId | null) {
        this.declaration = declaration;
        this.receiver = receiver;
        this.constructed = constructed;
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
    private readonly receiver: Receiver | null;
    private readonly constructed: TypeId | null;

    constructor(first: Family | BoundFamily, second: Family | null, receiver: Receiver | null, constructed: TypeId | null) {
        this.first = first;
        this.second = second;
        this.receiver = receiver;
        this.constructed = constructed;
    }

    static functions(family: Family): Overloads { return new Overloads(family, null, null, null); }

    count(): uint32 {
        const first = this.first;
        if (is<BoundFamily>(first)) return first.count();
        const second = this.second;
        return second === null ? first.count() : first.count() + second.count();
    }

    choice(bindings: Bindings, rows: TypedRows, position: uint32): Candidate {
        const first = this.first;
        if (!is<BoundFamily>(first)) return new Candidate(this.at(bindings, position), this.receiver, this.constructed);
        const receiver = first.at(rows.requirements, position);
        if (receiver.requirement === null) throw new Error("Expected a required member");
        return new Candidate(receiver.requirement.member, receiver, null);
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

// Something with this name in a class that the target has left out.
export function leftOutMember(bindings: Bindings, owner: DeclarationId, name: string): uint32 | null {
    const syntax = bindings.syntax();
    if (syntax.items.omissionCount() === 0) return null;
    return syntax.items.left(syntax.fileOf(bindings.definition(owner)).parsed.unit().key(), memberName(spelling(syntax, bindings.nameNode(owner)), name));
}

// Something with the name of this function that the target has left out.
export function leftOut(bindings: Bindings, declaration: DeclarationId): uint32 | null {
    const syntax = bindings.syntax();
    if (syntax.items.omissionCount() === 0) return null;
    const name = spelling(syntax, bindings.nameNode(declaration));
    const owner = bindings.parent(declaration);
    if (owner !== null) return leftOutMember(bindings, owner, name);
    return syntax.items.left(syntax.fileOf(bindings.definition(declaration)).parsed.unit().key(), name);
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
    if (first === null) return second === null ? null : Overloads.functions(second);
    const shared = second !== null && second.first.same(first.first);
    return new Overloads(first, shared ? null : second, null, null);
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
