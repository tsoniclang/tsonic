import { IdList } from "../base/id-list.js";
import { issueRESOURCE01, issueSIG01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { CoreDeclaration } from "../names/core.js";
import { libraryAtomic, libraryMutex, libraryShared } from "../names/standard.js";
import { Error, is, type ImplicitlyCopyable, type mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { atomicDomain, type Kind, kindAbsence, kindAtomic, kindError, kindGuard, kindMutex, kindShared, kindString, kindVoid, kindWeak,
    libraryKind } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import { ownedPassing, type TypeId, type TypeRow } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import { settled } from "./callables.js";
import type { Context } from "./context.js";
import { createAtomic, createMutex, createShared, type ExpressionId, Faulty, loadAtomic, lockMutex, Payload, readMessage,
    type ResourceOperation, Rights, storeAtomic, type TypedExpression, upgradeWeak, weakenShared } from "./expressions.js";
import { Destination } from "./findings.js";
import { resolve } from "./static.js";
import { Grant } from "./transfers.js";
import { shown } from "./interfaces.js";

// The operation behind this member of a library type.
export function operationOf(types: Types, type: TypeId, name: string): ResourceOperation | null {
    const kind = types.kind(type);
    if (kind.same(kindShared)) return name === "weak" ? weakenShared : null;
    if (kind.same(kindWeak)) return name === "upgrade" ? upgradeWeak : null;
    if (kind.same(kindMutex)) return name === "lock" ? lockMutex : null;
    if (!kind.same(kindAtomic)) return null;
    if (name === "load") return loadAtomic;
    return name === "store" ? storeAtomic : null;
}

export function hasPayload(types: Types, type: TypeId, name: string): boolean {
    const kind = types.kind(type);
    return name === "value" && (kind.same(kindShared) || kind.same(kindGuard));
}

// The text of an error, as a value of its own.
export function message(context: Context, rows: mut<TypedRows>, node: NodeId, base: ExpressionId): ExpressionId {
    const type = rows.expressions.at(base).type;
    const call = rows.resource(readMessage, type, base, null, null);
    return rows.expression(node, context.headers.types().existingPrimitive(kindString), call);
}

export function hasMessage(types: Types, type: TypeId, name: string): boolean {
    return name === "message" && types.kind(type).same(kindError);
}

// The value inside. A guard gives it for change, but nobody can take it out.
export function payload(context: Context, rows: mut<TypedRows>, node: NodeId, name: NodeId, base: ExpressionId): ExpressionId {
    const type = rows.expressions.at(base).type;
    const types = context.headers.types();
    const inside = types.argument(type, 0);
    const rights = new Rights(name, ownedPassing, types.kind(type).same(kindGuard), false);
    return rows.expression(node, inside, new Payload(base, rights));
}

function creation(value: CoreDeclaration): ResourceOperation | null {
    if (value.denotes(libraryShared)) return createShared;
    if (value.denotes(libraryMutex)) return createMutex;
    return value.denotes(libraryAtomic) ? createAtomic : null;
}

export function creates(value: CoreDeclaration): boolean { return creation(value) !== null; }

function applied(context: mut<Context>, kind: Kind, payload: TypeId): TypeId {
    let actuals = new IdList<TypeRow>();
    actuals.append(payload);
    return context.headers.editTypes().library(kind, actuals);
}

export class ResourceMember implements ImplicitlyCopyable {
    readonly operation: ResourceOperation;
    readonly receiver: ExpressionId;

    constructor(operation: ResourceOperation, receiver: ExpressionId) {
        this.operation = operation;
        this.receiver = receiver;
    }
}

// A built-in operation with its receiver. The value that it takes comes later.
export class ResourceUse implements ImplicitlyCopyable {
    private readonly operation: ResourceOperation;
    // The library type with its payload.
    private readonly type: TypeId;
    private readonly result: TypeId;
    private readonly receiver: ExpressionId | null;
    private readonly input: Destination | null;

    private constructor(operation: ResourceOperation, type: TypeId, result: TypeId, receiver: ExpressionId | null,
        input: Destination | null) {
        this.operation = operation;
        this.type = type;
        this.result = result;
        this.receiver = receiver;
        this.input = input;
    }

    // `target` is the name with its one type argument.
    static construct(context: mut<Context>, target: NodeId, value: CoreDeclaration, reports: mut<Reports>): ResourceUse | null {
        const operation = creation(value);
        if (operation === null) throw new Error("Expected a resource with a constructor");
        const argument = context.bindings.syntax().child(target, 1);
        if (!resolve(context, argument, reports)) return null;
        const inside = context.headers.typeAt(argument);
        if (inside === null) return null;
        const syntax = context.bindings.syntax();
        const kind = context.headers.types().kind(inside);
        if (kind.same(kindVoid)) {
            reports.report(Finding.plain(issueSIG01, syntax.span(argument), null));
            return null;
        }
        if (operation.same(createAtomic) && !atomicDomain(kind)) {
            const name = syntax.child(target, 0);
            reports.report(Finding.plain(issueRESOURCE01, syntax.span(argument), syntax.span(name)));
            return null;
        }
        const type = applied(context, libraryKind(value), inside);
        return new ResourceUse(operation, type, type, null, Destination.builtIn(inside));
    }

    static member(context: mut<Context>, rows: TypedRows, target: ResourceMember, reports: mut<Reports>): ResourceUse | null {
        const operation = target.operation;
        const receiver = target.receiver;
        const base = rows.expressions.at(receiver);
        const type = base.type;
        const inside = context.headers.types().argument(type, 0);
        if (operation.same(loadAtomic)) return new ResourceUse(operation, type, inside, receiver, null);
        if (operation.same(storeAtomic)) {
            const nothing = context.headers.types().existingPrimitive(kindVoid);
            return new ResourceUse(operation, type, nothing, receiver, Destination.builtIn(inside));
        }
        if (operation.same(weakenShared)) return new ResourceUse(operation, type, applied(context, kindWeak, inside), receiver, null);
        if (operation.same(lockMutex)) return new ResourceUse(operation, type, applied(context, kindGuard, inside), receiver, null);
        let arms = new IdList<TypeRow>();
        arms.append(applied(context, kindShared, inside));
        arms.append(context.headers.types().existingPrimitive(kindAbsence));
        const site = context.bindings.syntax().span(base.node);
        const upgraded = context.headers.editTypes().union(arms, reports, site);
        return upgraded === null ? null : new ResourceUse(operation, type, upgraded, receiver, null);
    }

    destination(): Destination {
        if (this.input === null) throw new Error("Operation without an argument");
        return this.input;
    }

    // Null if the operation does not take the value.
    apply(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, argument: ExpressionId | null, reports: mut<Reports>): ExpressionId | null {
        const input = this.input;
        const given = input === null || argument === null ? null : shown(context, rows, input.type, argument, reports);
        if (input !== null && given !== null) {
            const value: TypedExpression = rows.expressions.at(given);
            if (is<Faulty>(value.meaning) || !input.fits(context, value.node, value.type, reports)
                || !Grant.binding(ownedPassing, input.type).accepts(context, rows, value, reports)
                || !settled(context, rows, given, reports)) return null;
        }
        const taken = input === null ? null : input.type;
        const call = rows.resource(this.operation, this.type, this.receiver, given, taken);
        return rows.expression(node, this.result, call);
    }
}
