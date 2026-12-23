import type { DeclarationId } from "../names/declaration.js";
import { Error, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import { CallableHeader } from "../signatures/publication.js";
import type { NodeId } from "../syntax/node.js";
import { kindVariable } from "../types/domains.js";
import type { TypeId } from "../types/type-rows.js";
import { type Context, unwritten } from "./context.js";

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

// One binder can name the same requirement through two applications of its interface.
export function requiredMember(context: Context, type: TypeId, name: NodeId): Requirement | null {
    if (!context.headers.types().kind(type).same(kindVariable)) return null;
    let selected: Requirement | null = null;
    for (let i: uint32 = 0; i < context.headers.claimCount(type); i += 1) {
        const bound = context.headers.claim(type, i);
        const member = context.bindings.instanceMember(bound.environment.owner, name);
        if (member === null) continue;
        const signature = context.headers.requirement(bound.head, member);
        if (signature === null) throw new Error("Missing projected interface requirement");
        if (selected !== null) {
            if (selected.member.same(member) && selected.signature.same(signature)) continue;
            return unwritten(name);
        }
        selected = new Requirement(bound.head, member, signature);
    }
    return selected;
}

export function requiredHeader(context: Context, requirement: Requirement, header: CallableHeader): CallableHeader {
    const signature = requirement.signature;
    return new CallableHeader(signature, header.receiver, context.headers.types().resultType(signature), null);
}
