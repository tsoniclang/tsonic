import type { Reports } from "../../diagnostics/reports.js";
import type { ExpressionId } from "../rows/expressions.js";
import { type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import { typeParameterCount } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Family } from "../../names/declarations/symbol.js";
import { type borrow, Error, type ImplicitlyCopyable, is, type uint32, type mut } from "../../platform/core.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import { memberName } from "../../source/items.js";
import { type NumericOperator, operatorSlot } from "../../syntax/tokens/operators.js";
import { ClassType, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { BoundFamily, Receiver, RequiredOperator, requiredMembers } from "./interfaces.js";
import type { Context } from "../context/context.js";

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
        if (!this.declaration.same(other.declaration)) {
            return false;
        }
        const left = this.receiver;
        const right = other.receiver;
        if (left === null || right === null || left.requirement === null || right.requirement === null) {
            return false;
        }
        return (
            left.type.same(right.type) &&
            left.requirement.member.same(right.requirement.member) &&
            left.requirement.signature.same(right.requirement.signature)
        );
    }
}

// What the target has left out under the names that a choice asks: the last omission of each. An operator asks the classes
// of both operands.
export class LeftOut implements ImplicitlyCopyable {
    readonly first: uint32 | null;
    readonly second: uint32 | null;

    constructor(first: uint32 | null, second: uint32 | null) {
        const same = first !== null && second !== null && first === second;
        this.first = first;
        this.second = same ? null : second;
    }

    none(): boolean {
        return this.first === null && this.second === null;
    }
}

// The candidates of a call, in the order in which a failure is explained.
export class Overloads implements ImplicitlyCopyable {
    // Null for an operator that the target has left out of each class.
    private readonly first: Family | BoundFamily | null;
    private readonly second: Family | null;
    private readonly receiver: Receiver | null;
    private readonly constructed: TypeId | null;
    readonly missing: LeftOut;

    constructor(
        first: Family | BoundFamily | null,
        second: Family | null,
        receiver: Receiver | null,
        constructed: TypeId | null,
        missing: LeftOut,
    ) {
        this.first = first;
        this.second = second;
        this.receiver = receiver;
        this.constructed = constructed;
        this.missing = missing;
    }

    count(): uint32 {
        const first = this.first;
        if (first === null) {
            return 0;
        }
        if (is<BoundFamily>(first)) {
            return first.count();
        }
        const second = this.second;
        return second === null ? first.count() : first.count() + second.count();
    }

    choice(bindings: Bindings, rows: TypedRows, position: uint32): Candidate {
        const first = this.first;
        if (first === null || !is<BoundFamily>(first)) {
            return new Candidate(this.at(bindings, position), this.receiver, this.constructed);
        }
        const receiver = first.at(rows.requirements, position);
        if (receiver.requirement === null) {
            throw new Error("Expected a required member");
        }
        return new Candidate(receiver.requirement.member, receiver, null);
    }

    at(bindings: Bindings, position: uint32): DeclarationId {
        const first = this.first;
        if (first === null || is<BoundFamily>(first)) {
            throw new Error("Expected an ordinary family");
        }
        const count = first.count();
        if (position < count) {
            return bindings.overload(first, position);
        }
        const second = this.second;
        if (second === null) {
            throw new Error("Missing candidate");
        }
        return bindings.overload(second, position - count);
    }
}

// Something with this name in a class that the target has left out.
export function leftOutMember(bindings: Bindings, owner: DeclarationId, name: string): uint32 | null {
    const syntax = bindings.syntax();
    if (syntax.items.omissionCount() === 0) {
        return null;
    }
    return syntax.items.left(
        syntax.fileOf(bindings.definition(owner)).parsed.unit().key(),
        memberName(bindings.publishedName(owner), name),
    );
}

// Something with the name of this function that the target has left out.
export function leftOut(bindings: Bindings, declaration: DeclarationId): uint32 | null {
    const syntax = bindings.syntax();
    if (syntax.items.omissionCount() === 0) {
        return null;
    }
    const owner = bindings.parent(declaration);
    if (owner !== null) {
        // A member's native id need not resemble its source spelling.
        return leftOutMember(bindings, owner, spelling(syntax, bindings.nameNode(declaration)));
    }
    return syntax.items.left(
        syntax.fileOf(bindings.definition(declaration)).parsed.unit().key(),
        bindings.publishedName(declaration),
    );
}

function classOf(context: Context, type: TypeId | null): DeclarationId | null {
    if (type === null) {
        return null;
    }
    const shape = context.headers.types().at(type).shape;
    return is<ClassType>(shape) ? shape.declaration : null;
}

export function requiredOperation(
    context: mut<Context>,
    rows: mut<TypedRows>,
    left: ExpressionId,
    operator: NumericOperator | null,
    reports: mut<Reports>,
): Overloads | null {
    const slot = operatorSlot(operator);
    const subject = rows.expressions.at(left);
    if (slot === null || !context.headers.types().open(subject.type)) {
        return null;
    }
    const receiver = new Receiver(left, subject.type, null);
    const name = new RequiredOperator(subject.node, slot);
    const selected = requiredMembers(context, receiver, name, rows, reports);
    return selected === null ? null : new Overloads(selected, null, null, null, new LeftOut(null, null));
}

// Null if no class of an operand has the operator, and none was left out. An operand without a type is not known yet.
export function operatorOverloads(
    context: Context,
    operator: NumericOperator | null,
    left: TypeId | null,
    right: TypeId | null,
): Overloads | null {
    const slot = operatorSlot(operator);
    if (slot === null) {
        return null;
    }
    const bindings: borrow<Bindings> = context.bindings;
    const one = classOf(context, left);
    const other = classOf(context, right);
    const first = one === null ? null : bindings.operatorFamily(one, slot);
    const second = other === null ? null : bindings.operatorFamily(other, slot);
    const missing = new LeftOut(
        one === null ? null : leftOutMember(bindings, one, slot.name),
        other === null ? null : leftOutMember(bindings, other, slot.name),
    );
    if (first === null) {
        return second === null && missing.none() ? null : new Overloads(second, null, null, null, missing);
    }
    const shared = second !== null && second.first.same(first.first);
    return new Overloads(first, shared ? null : second, null, null, missing);
}

// What a literal at this position is, if nothing else has to be known for it.
export function fixedInput(context: Context, overloads: Overloads, position: uint32): TypeId | null {
    if (overloads.count() !== 1 || !overloads.missing.none()) {
        return null;
    }
    const only = overloads.at(context.bindings, 0);
    const header = context.headers.at(only);
    if (!is<CallableHeader>(header)) {
        return null;
    }
    if (typeParameterCount(context.bindings.syntax(), context.bindings.definition(only)) !== 0) {
        return null;
    }
    return context.headers.types().parameterType(header.signature, position);
}
