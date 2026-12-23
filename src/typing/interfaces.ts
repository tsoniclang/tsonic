import { chargeCandidate } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, type List, rowAt, rowCount } from "../platform/list.js";
import { CallableHeader } from "../signatures/publication.js";
import type { NodeId } from "../syntax/node.js";
import { kindVariable } from "../types/domains.js";
import type { TypeId } from "../types/type-rows.js";
import type { Context } from "./context.js";
import type { ExpressionId } from "./expressions.js";
import { Requirement } from "./targets.js";

export class Receiver implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly type: TypeId;
    readonly requirement: Requirement | null;

    constructor(id: ExpressionId, type: TypeId, requirement: Requirement | null) {
        this.requirement = requirement;
        this.id = id;
        this.type = type;
    }
}

export class BoundFamily implements ImplicitlyCopyable {
    private readonly id: ExpressionId;
    private readonly type: TypeId;
    private readonly first: uint32;
    private readonly width: uint32;

    constructor(id: ExpressionId, type: TypeId, first: uint32, width: uint32) {
        this.id = id;
        this.type = type;
        this.first = first;
        this.width = width;
    }

    count(): uint32 { return this.width; }

    at(rows: List<Requirement>, index: uint32): Receiver {
        return new Receiver(this.id, this.type, rowAt(rows, this.first + index));
    }
}

// Keep the proving head even if two bounds project the same signature.
export function requiredMembers(context: Context, receiver: Receiver, name: NodeId,
    rows: mut<List<Requirement>>, reports: mut<Reports>): BoundFamily | null {
    const type = receiver.type;
    if (!context.headers.types().kind(type).same(kindVariable)) return null;
    const first = rowCount(rows);
    const count = context.headers.claimCount(type);
    if (!reports.admitWork(chargeCandidate, count, context.bindings.syntax().span(name))) return null;
    for (let i: uint32 = 0; i < count; i += 1) {
        const bound = context.headers.claim(type, i);
        const member = context.bindings.instanceMember(bound.environment.owner, name);
        if (member === null) continue;
        const signature = context.headers.requirement(bound.head, member);
        if (signature === null) throw new Error("Missing projected interface requirement");
        appendRow(rows, new Requirement(bound.head, member, signature));
    }
    const width = rowCount(rows) - first;
    return width === 0 ? null : new BoundFamily(receiver.id, type, first, width);
}

export function requiredHeader(context: Context, requirement: Requirement, header: CallableHeader): CallableHeader {
    const signature = requirement.signature;
    return new CallableHeader(signature, header.receiver, context.headers.types().resultType(signature), null);
}
