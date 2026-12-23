import { IdList } from "../base/id-list.js";
import type { DeclarationId } from "../names/declaration.js";
import { typeParameterCount } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import type { Family } from "../names/symbol.js";
import { Error, type ImplicitlyCopyable, is, move, type uint32 } from "../platform/core.js";
import { CallableHeader } from "../signatures/publication.js";
import { type NumericOperator, operatorSlot, type SlotOperator } from "../syntax/operators.js";
import { ClassType, type TypeId, type TypeRow } from "../types/type-rows.js";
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

// An argument of an overloaded call.
export class Offer implements ImplicitlyCopyable {
    private readonly overloads: Overloads;
    private readonly position: uint32;
    private readonly count: uint32;

    constructor(overloads: Overloads, position: uint32, count: uint32) {
        this.overloads = overloads;
        this.position = position;
        this.count = count;
    }

    // The types that the candidates want for it, each once. A type that still has to be inferred is not among them.
    types(context: Context, rows: TypedRows): IdList<TypeRow> {
        const types = context.headers.types();
        let found = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < this.overloads.count(); i += 1) {
            const candidate = this.overloads.choice(context.bindings, rows, i);
            const header = context.headers.at(candidate.declaration);
            if (!is<CallableHeader>(header)) continue;
            const requirement = candidate.receiver === null ? null : candidate.receiver.requirement;
            const signature = requirement === null ? header.signature : requirement.signature;
            if (types.parameterCount(signature) !== this.count) continue;
            const type = types.parameterType(signature, this.position);
            let known = types.open(type);
            for (let j: uint32 = 0; j < found.count(); j += 1) if (found.at(j).same(type)) known = true;
            if (!known) found.append(type);
        }
        return move(found);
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
