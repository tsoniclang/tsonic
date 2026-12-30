import { memberClaims, projectMember } from "../inputs/callee.js";
import type { SlotOperator } from "../../syntax/tokens/operators.js";
import { issueSEND01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import { sendable, shareable } from "../../names/declarations/standard.js";
import { ThreadClaim } from "../../signatures/types/threads.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type Subject, subjectType } from "../../types/formation/bounds.js";
import { Question, prove, Proven } from "../../signatures/relations/conditions.js";
import { kindInterface, kindNominal, kindUnion, kindVariable } from "../../types/domains/domains.js";
import { Claim, noArguments, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Faulty, FunctionReference, Shown, type TypedExpression } from "../rows/expressions.js";
import { covers, viewed } from "../values/slices.js";
import { Requirement } from "../rows/targets.js";
import type { Grant } from "../places/transfers.js";

export class Receiver implements ImplicitlyCopyable {
    readonly id: ExpressionId | null;
    readonly type: TypeId;
    readonly requirement: Requirement | null;

    constructor(id: ExpressionId | null, type: TypeId, requirement: Requirement | null) {
        this.requirement = requirement;
        this.id = id;
        this.type = type;
    }
}

export class BoundFamily implements ImplicitlyCopyable {
    private readonly id: ExpressionId | null;
    private readonly type: TypeId;
    private readonly first: uint32;
    private readonly width: uint32;

    constructor(id: ExpressionId | null, type: TypeId, first: uint32, width: uint32) {
        this.id = id;
        this.type = type;
        this.first = first;
        this.width = width;
    }

    count(): uint32 {
        return this.width;
    }

    at(rows: List<Requirement>, index: uint32): Receiver {
        return new Receiver(this.id, this.type, rowAt(rows, this.first + index));
    }
}

export class RequiredOperator implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly key: SlotOperator;

    constructor(node: NodeId, key: SlotOperator) {
        this.node = node;
        this.key = key;
    }
}

// Keep the proving head even if two bounds project the same signature.
export function requiredMembers(
    context: mut<Context>,
    receiver: Receiver,
    name: NodeId | RequiredOperator,
    rows: mut<TypedRows>,
    reports: mut<Reports>,
): BoundFamily | null {
    const type = receiver.type;
    if (!context.headers.types().open(type)) {
        return null;
    }
    const first = rowCount(rows.requirements);
    const node = is<RequiredOperator>(name) ? name.node : name;
    const site = context.bindings.syntax().span(node);
    const subject = receiver.id === null ? context.declared(type) : context.observed(rows, receiver.id);
    const claims = memberClaims(context, subject, node, reports);
    for (let i: uint32 = 0; i < claims.count(); i += 1) {
        const contract = claims.at(i);
        const owner = context.headers.types().nominalOwner(contract);
        const family = is<RequiredOperator>(name) ? context.bindings.operatorFamily(owner, name.key) : null;
        const member = is<RequiredOperator>(name) ? null : context.bindings.instanceMember(owner, name);
        if (family === null && member === null) {
            continue;
        }
        const width: uint32 = family === null ? 1 : family.count();
        if (!reports.admitWork(chargeCandidate, width, site)) {
            return null;
        }
        for (let j: uint32 = 0; j < width; j += 1) {
            const method = family === null ? member : context.bindings.overload(family, j);
            if (method === null) {
                throw new Error("Missing bound member");
            }
            const header = context.headers.at(method);
            if (
                is<CallableHeader>(header) &&
                !is<RequiredOperator>(name) &&
                (header.receiver === null) !== (receiver.id === null)
            ) {
                continue;
            }
            const requirement = projectMember(context, type, contract, method, reports);
            if (requirement !== null) {
                appendRow(rows.requirements, requirement);
            }
        }
    }
    const width = rowCount(rows.requirements) - first;
    return width === 0 ? null : new BoundFamily(receiver.id, type, first, width);
}

export function requiredHeader(context: Context, requirement: Requirement, header: CallableHeader): CallableHeader {
    const signature = requirement.signature;
    return new CallableHeader(
        signature,
        header.receiver,
        context.headers.types().resultType(signature),
        null,
        header.suspension,
    );
}

// The interface that a destination shows, and what proves it.
class Fit implements ImplicitlyCopyable {
    readonly seen: TypeId;
    readonly head: NodeId | null;

    constructor(seen: TypeId, head: NodeId | null) {
        this.seen = seen;
        this.head = head;
    }
}

// A type that can implement an interface.
function concrete(context: Context, type: TypeId): boolean {
    const kind = context.headers.types().kind(type);
    return kind.same(kindNominal) || kind.same(kindVariable);
}

// The only interface of the destination that the type fits. Null if the destination has the type itself.
function interfaceOf(
    context: mut<Context>,
    to: TypeId,
    from: Subject,
    site: NodeId,
    reports: mut<Reports>,
): Fit | null {
    if (!concrete(context, subjectType(from))) {
        return null;
    }
    const union = context.headers.types().kind(to).same(kindUnion);
    const count: uint32 = union ? context.headers.types().alternativeCount(to) : 1;
    let found: Fit | null = null;
    for (let i: uint32 = 0; i < count; i += 1) {
        const arm = union ? context.headers.types().alternative(to, i) : to;
        if (arm.same(subjectType(from))) {
            return null;
        }
        if (!context.headers.types().kind(arm).same(kindInterface)) {
            continue;
        }
        const type = subjectType(from);
        let head: NodeId | null = null;
        if (context.headers.types().kind(type).same(kindVariable)) {
            const predicate = context.headers.editTypes().predicate(new Claim(arm));
            const request = new Question(from, predicate, noArguments, site);
            const answer = prove(context.bindings, context.headers, request, reports);
            if (!is<Proven>(answer)) {
                if (reports.stopped()) {
                    return null;
                }
                continue;
            }
        } else {
            const span = context.bindings.syntax().span(site);
            head = context.headers.shows(type, arm, span, reports);
            if (reports.stopped()) {
                return null;
            }
            if (head === null) {
                continue;
            }
        }
        if (found !== null) {
            return null;
        }
        found = new Fit(arm, head);
    }
    return found;
}

export function converts(
    context: mut<Context>,
    to: TypeId,
    from: Subject,
    site: NodeId,
    reports: mut<Reports>,
): boolean {
    return (
        covers(context.headers.types(), to, subjectType(from)) || interfaceOf(context, to, from, site, reports) !== null
    );
}

// The value as this destination holds it. A value that is not converted keeps its row.
export function shown(
    context: mut<Context>,
    rows: mut<TypedRows>,
    grant: Grant,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId {
    const value: TypedExpression = rows.expressions.at(id);
    if (is<Faulty>(value.meaning)) {
        return id;
    }
    const site = context.bindings.syntax().span(value.node);
    const reference = value.meaning;
    if (
        is<FunctionReference>(reference) &&
        context.headers.types().baseType(grant.type).same(value.type) &&
        !grant.type.same(value.type)
    ) {
        return rows.expression(value.node, grant.type, reference);
    }
    const observed = context.observed(rows, id);
    const fit = interfaceOf(context, grant.type, observed, value.node, reports);
    if (fit === null) {
        return viewed(context, rows, grant, id, reports);
    }
    const contract = context.headers.types().at(fit.seen).contract;
    if (contract !== null) {
        const syntax = context.bindings.syntax();
        if (
            (contract.sends &&
                !context.headers.requireThread(syntax, new ThreadClaim(site, observed, sendable), reports)) ||
            (contract.shares &&
                !context.headers.requireThread(syntax, new ThreadClaim(site, observed, shareable), reports))
        ) {
            if (!reports.stopped()) {
                reports.report(Finding.plain(issueSEND01, site, null));
            }
            return id;
        }
    }
    const result = rows.expression(value.node, fit.seen, new Shown(id, fit.head));
    if (rows.fails(id)) {
        rows.fail(result);
    }
    return result;
}

// The same for a place that can have a loan for change. Only storage of exactly its type can be changed as this type.
export function held(
    context: mut<Context>,
    rows: mut<TypedRows>,
    grant: Grant,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId {
    return grant.mode.mutable() ? viewed(context, rows, grant, id, reports) : shown(context, rows, grant, id, reports);
}

// Whether an argument of a class says nothing about the parameter.
export function silent(context: mut<Context>, to: TypeId, from: Subject, site: NodeId, reports: mut<Reports>): boolean {
    if (!concrete(context, subjectType(from))) {
        return false;
    }
    const types = context.headers.types();
    if (types.kind(to).same(kindInterface)) {
        return true;
    }
    return types.kind(to).same(kindUnion) && converts(context, to, from, site, reports);
}
