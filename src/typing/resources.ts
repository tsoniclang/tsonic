import { IdList } from "../base/id-list.js";
import { issueCAP04, issueRESOURCE01, issueSIG01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { CoreDeclaration } from "../names/core.js";
import { libraryAtomic, libraryMutex, libraryShared } from "../names/standard.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { atomicDomain, type Kind, kindAbsence, kindAtomic, kindError, kindGuard, kindList, kindMutex, kindShared, kindString, kindUInt32, kindVoid, kindWeak,
    libraryKind } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import { explicitCopy, supportsCopy } from "../types/relations.js";
import { mutablePassing, ownedPassing, type TypeId, type TypeRow } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import { settled } from "./callables.js";
import type { Context } from "./context.js";
import { countList, createAtomic, createMutex, createShared, type ExpressionId, Faulty, loadAtomic, lockMutex, Payload, popFromList, readMessage,
    removeFromList, resizeList, type ResourceOperation, Rights, storeAtomic, type TypedExpression, upgradeWeak, weakenShared } from "./expressions.js";
import { Destination } from "./findings.js";
import { ListInputs, listOperation } from "./lists.js";
import { resolve } from "./static.js";
import { Grant } from "./transfers.js";
import { shown } from "./interfaces.js";

// The operation behind this member of a library type.
export function operationOf(types: Types, type: TypeId, name: string): ResourceOperation | null {
    const kind = types.kind(type);
    if (kind.same(kindShared)) return name === "weak" ? weakenShared : null;
    if (kind.same(kindWeak)) return name === "upgrade" ? upgradeWeak : null;
    if (kind.same(kindMutex)) return name === "lock" ? lockMutex : null;
    if (kind.same(kindList)) return listOperation(types, type, name);
    if (!kind.same(kindAtomic)) return null;
    if (name === "load") return loadAtomic;
    return name === "store" ? storeAtomic : null;
}

export function hasPayload(types: Types, type: TypeId, name: string): boolean {
    const kind = types.kind(type);
    return name === "value" && (kind.same(kindShared) || kind.same(kindGuard));
}

// A property that is computed when it is read: the text of an error, and the number of elements of a list.
export function propertyOf(types: Types, type: TypeId, name: string): ResourceOperation | null {
    const kind = types.kind(type);
    if (name === "message") return kind.same(kindError) ? readMessage : null;
    return name === "count" && kind.same(kindList) ? countList : null;
}

export function property(context: Context, rows: mut<TypedRows>, node: NodeId, base: ExpressionId,
    operation: ResourceOperation): ExpressionId {
    const type = rows.expressions.at(base).type;
    let inputs = new IdList<TypedExpression>();
    inputs.append(base);
    const call = rows.resource(operation, type, inputs, null);
    const result = operation.same(countList) ? kindUInt32 : kindString;
    return rows.expression(node, context.headers.types().existingPrimitive(result), call);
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

// The type or `null`.
function optional(context: mut<Context>, type: TypeId, node: NodeId, reports: mut<Reports>): TypeId | null {
    let arms = new IdList<TypeRow>();
    arms.append(type);
    arms.append(context.headers.types().existingPrimitive(kindAbsence));
    const site = context.bindings.syntax().span(node);
    return context.headers.editTypes().union(arms, reports, site);
}

export class ResourceMember implements ImplicitlyCopyable {
    readonly operation: ResourceOperation;
    readonly receiver: ExpressionId;

    constructor(operation: ResourceOperation, receiver: ExpressionId) {
        this.operation = operation;
        this.receiver = receiver;
    }
}

// How many values an operation takes besides its receiver.
export function inputCount(operation: ResourceOperation): uint32 {
    return operation.same(storeAtomic) ? 1 : ListInputs.of(operation).count();
}

// A number, and the value that comes last.
class Inputs implements ImplicitlyCopyable {
    readonly number: Destination | null;
    readonly last: Destination | null;

    constructor(number: Destination | null, last: Destination | null) {
        this.number = number;
        this.last = last;
    }

    static value(last: Destination | null): Inputs { return new Inputs(null, last); }
}

// A built-in operation with its receiver. The values that it takes come later.
export class ResourceUse implements ImplicitlyCopyable {
    private readonly operation: ResourceOperation;
    // The library type with its payload.
    private readonly type: TypeId;
    private readonly result: TypeId;
    private readonly receiver: ExpressionId | null;
    private readonly inputs: Inputs;

    private constructor(operation: ResourceOperation, type: TypeId, result: TypeId, receiver: ExpressionId | null,
        inputs: Inputs) {
        this.operation = operation;
        this.type = type;
        this.result = result;
        this.receiver = receiver;
        this.inputs = inputs;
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
        return new ResourceUse(operation, type, type, null, Inputs.value(Destination.builtIn(inside)));
    }

    static member(context: mut<Context>, rows: TypedRows, target: ResourceMember, reports: mut<Reports>): ResourceUse | null {
        const operation = target.operation;
        const receiver = target.receiver;
        const base = rows.expressions.at(receiver);
        const type = base.type;
        const inside = context.headers.types().argument(type, 0);
        if (context.headers.types().kind(type).same(kindList)) return ResourceUse.list(context, rows, target, reports);
        if (operation.same(loadAtomic)) return new ResourceUse(operation, type, inside, receiver, Inputs.value(null));
        if (operation.same(storeAtomic)) {
            const nothing = context.headers.types().existingPrimitive(kindVoid);
            return new ResourceUse(operation, type, nothing, receiver, Inputs.value(Destination.builtIn(inside)));
        }
        if (operation.same(weakenShared)) return new ResourceUse(operation, type, applied(context, kindWeak, inside), receiver, Inputs.value(null));
        if (operation.same(lockMutex)) return new ResourceUse(operation, type, applied(context, kindGuard, inside), receiver, Inputs.value(null));
        const shared = applied(context, kindShared, inside);
        const upgraded = optional(context, shared, base.node, reports);
        return upgraded === null ? null : new ResourceUse(operation, type, upgraded, receiver, Inputs.value(null));
    }

    private static list(context: mut<Context>, rows: TypedRows, target: ResourceMember, reports: mut<Reports>): ResourceUse | null {
        const operation = target.operation;
        const base = rows.expressions.at(target.receiver);
        const types = context.headers.types();
        const element = types.argument(base.type, 0);
        const site = context.bindings.syntax().span(base.node);
        if (operation.same(resizeList) && !supportsCopy(types, element, explicitCopy, reports, site)) {
            if (!reports.stopped()) reports.report(Finding.plain(issueCAP04, site, null));
            return null;
        }
        let result: TypeId | null = types.existingPrimitive(kindVoid);
        const takes = ListInputs.of(operation);
        const number = takes.number ? Destination.builtIn(types.existingPrimitive(kindUInt32)) : null;
        if (operation.same(removeFromList)) result = element;
        else if (operation.same(popFromList)) result = optional(context, element, base.node, reports);
        if (result === null) return null;
        return new ResourceUse(operation, base.type, result, target.receiver, new Inputs(number, takes.element ? Destination.builtIn(element) : null));
    }

    destination(position: uint32): Destination {
        const input = position === 0 && this.inputs.number !== null ? this.inputs.number : this.inputs.last;
        if (input === null) throw new Error("Operation without this argument");
        return input;
    }

    // An operation that changes its receiver needs it for itself.
    private admits(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, reports: mut<Reports>): boolean {
        const id = this.receiver;
        if (id === null || !this.operation.receiver.mutable()) return true;
        const value: TypedExpression = rows.expressions.at(id);
        if (!Grant.argument(mutablePassing, value.type, null).accepts(context, rows, value, reports)) return false;
        const site = context.bindings.syntax().span(node);
        context.flow.exclusive(rows, id, site, reports);
        return true;
    }

    // The next value as the operation takes it, or null.
    private taken(context: mut<Context>, rows: mut<TypedRows>, last: boolean, given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>): ExpressionId | null {
        const input = last ? this.inputs.last : this.inputs.number;
        if (input === null || reports.stopped()) return null;
        const mode = last ? this.operation.given : ownedPassing;
        const id = shown(context, rows, input.type, given.pop(), reports);
        const value: TypedExpression = rows.expressions.at(id);
        const grant = mode.owned() ? Grant.binding(mode, input.type) : Grant.argument(mode, input.type, null);
        if (is<Faulty>(value.meaning) || !input.fits(context, value.node, value.type, reports)
            || !grant.accepts(context, rows, value, reports) || !settled(context, rows, id, reports)) return null;
        return id;
    }

    // The last written input comes first in `given`. Null if the operation does not take a value.
    apply(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>): ExpressionId | null {
        const admitted = this.admits(context, rows, node, reports);
        const number = this.taken(context, rows, false, given, reports);
        const last = this.taken(context, rows, true, given, reports);
        const input = this.inputs.last;
        if (!admitted || (this.inputs.number !== null && number === null) || (input !== null && last === null)) return null;
        let inputs = new IdList<TypedExpression>();
        const receiver = this.receiver;
        if (receiver !== null) inputs.append(receiver);
        if (number !== null) inputs.append(number);
        if (last !== null) inputs.append(last);
        const call = rows.resource(this.operation, this.type, inputs, input === null ? null : input.type);
        return rows.expression(node, this.result, call);
    }
}
