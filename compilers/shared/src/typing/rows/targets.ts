import { beside, type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Error, is, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { type CallableHeader, ClassHeader, InterfaceHeader } from "../../signatures/types/publication.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId, TypeRange } from "../../types/rows/type-rows.js";

export class Requirement implements ImplicitlyCopyable {
    readonly head: TypeId;
    readonly member: DeclarationId;
    readonly signature: TypeId;

    constructor(head: TypeId, member: DeclarationId, signature: TypeId) {
        this.head = head;
        this.member = member;
        this.signature = signature;
    }
}

export class DirectInput implements ImplicitlyCopyable {
    readonly binder: uint32;
    readonly position: uint32;
    constructor(binder: uint32, position: uint32) {
        this.binder = binder;
        this.position = position;
    }
}

export class InferredApplication implements ImplicitlyCopyable {
    readonly actuals: TypeRange;
    readonly first: uint32;
    readonly count: uint32;
    constructor(actuals: TypeRange, first: uint32, count: uint32) {
        this.actuals = actuals;
        this.first = first;
        this.count = count;
    }
}

// The application and signature chosen here stay together through lowering.
export class Selected implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly owner: TypeId | null;
    readonly actuals: TypeRange;
    readonly header: CallableHeader;
    readonly observed: InferredApplication | null;
    readonly bound: TypeId | NodeId | null;

    constructor(
        declaration: DeclarationId,
        owner: TypeId | null,
        actuals: TypeRange | InferredApplication,
        header: CallableHeader,
        bound: TypeId | NodeId | null,
    ) {
        this.bound = bound;
        this.declaration = declaration;
        this.owner = owner;
        this.observed = is<InferredApplication>(actuals) ? actuals : null;
        this.actuals = is<InferredApplication>(actuals) ? actuals.actuals : actuals;
        this.header = header;
    }
}

export function declaredOwner(bindings: Bindings, headers: Headers, declaration: DeclarationId): TypeId | null {
    const parent = bindings.parent(declaration);
    if (parent === null) {
        return null;
    }
    const definition = bindings.syntax().production(bindings.definition(declaration));
    if (beside(definition)) {
        return null;
    }
    const owner = headers.at(parent);
    if (is<InterfaceHeader>(owner)) {
        return owner.self;
    }
    if (!is<ClassHeader>(owner)) {
        throw new Error("Missing type of callable owner");
    }
    return owner.type;
}
