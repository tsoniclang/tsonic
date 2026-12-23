import type { DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, type ImplicitlyCopyable } from "../platform/core.js";
import type { Headers } from "../signatures/completed.js";
import { type CallableHeader, ClassHeader, InterfaceHeader } from "../signatures/publication.js";
import type { NodeId } from "../syntax/node.js";
import { Routine } from "../syntax/declaration.js";
import { routineStaticMethod } from "../syntax/declaration-roles.js";
import type { TypeId, TypeRange } from "../types/type-rows.js";

export class Requirement implements ImplicitlyCopyable {
    readonly head: NodeId;
    readonly member: DeclarationId;
    readonly signature: TypeId;

    constructor(head: NodeId, member: DeclarationId, signature: TypeId) {
        this.head = head;
        this.member = member;
        this.signature = signature;
    }
}

// The application and signature chosen here stay together through lowering.
export class Selected implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly owner: TypeId | null;
    readonly actuals: TypeRange;
    readonly header: CallableHeader;
    readonly bound: NodeId | null;

    constructor(declaration: DeclarationId, owner: TypeId | null, actuals: TypeRange, header: CallableHeader, bound: NodeId | null) {
        this.bound = bound;
        this.declaration = declaration;
        this.owner = owner;
        this.actuals = actuals;
        this.header = header;
    }
}

export function declaredOwner(bindings: Bindings, headers: Headers, declaration: DeclarationId): TypeId | null {
    const parent = bindings.parent(declaration);
    if (parent === null) return null;
    const definition = bindings.syntax().production(bindings.definition(declaration));
    if (is<Routine>(definition) && definition.modifiers.role.same(routineStaticMethod)) return null;
    const owner = headers.at(parent);
    if (is<InterfaceHeader>(owner)) return owner.self;
    if (!is<ClassHeader>(owner)) throw new Error("Missing type of callable owner");
    return owner.type;
}
