import { IdList } from "../base/id-list.js";
import { issueCAP04, issueFIELD04, issueRESOURCE01, issueSIG01, issueMAP01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { CoreDeclaration } from "../names/core.js";
import { spelling } from "../names/declaration.js";
import { libraryAtomic, libraryMutex, libraryShared, libraryMap, librarySet } from "../names/standard.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { atomicDomain, Kind, kindAbsence, kindBoolean, kindGuard, kindInt32, kindList, kindPosition, kindShared, kindString,
    kindUInt8, kindUInt32, kindVoid, kindWeak, libraryKind, scalarDomain, kindSlice, insideAt } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import { type BuiltIn, builtAtomic, builtMutex, builtResize, builtShared, builtMap, builtSet,
    builtGet } from "../types/operations.js";
import { isKey, passing } from "../types/keys.js";
import { explicitCopy, supportsCopy, implicitCopy } from "../types/relations.js";
import { ownedPassing, type TypeId, type TypeRow } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import { settled } from "./callables.js";
import type { Context } from "./context.js";
import { type ExpressionId, Faulty, Payload, Rights, type TypedExpression } from "./expressions.js";
import { Destination } from "./findings.js";
import { type Offer, offeredByName, type Result, type Shape, shapeBytes, shapeCount, shapeGuard, shapeInside, shapeNothing,
    shapeNumber, shapeObserver, shapeOrder, shapeOwner, shapePosition, shapeText, shapeTexts, shapeTruth, shapeByteView,
    shapeSlice, shapeKey } from "./offers.js";
import { resolve } from "./static.js";
import { Grant } from "./transfers.js";
import { shown } from "./interfaces.js";
import { inside } from "./slices.js";

export function hasPayload(types: Types, type: TypeId, name: string): boolean {
    const kind = types.kind(type);
    return name === "value" && (kind.same(kindShared) || kind.same(kindGuard));
}

// The value inside. A guard gives it for change, but nobody can take it out.
export function payload(context: Context, rows: mut<TypedRows>, node: NodeId, name: NodeId, base: ExpressionId): ExpressionId {
    const type = rows.expressions.at(base).type;
    const types = context.headers.types();
    const inside = types.argument(type, 0);
    const rights = new Rights(name, ownedPassing, types.kind(type).same(kindGuard), false);
    return rows.expression(node, inside, new Payload(base, rights));
}

function creation(value: CoreDeclaration): BuiltIn | null {
    if (value.denotes(libraryShared)) return builtShared;
    if (value.denotes(libraryMutex)) return builtMutex;
    if (value.denotes(libraryMap)) return builtMap;
    if (value.denotes(librarySet)) return builtSet;
    return value.denotes(libraryAtomic) ? builtAtomic : null;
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

function plainKind(shape: Shape): Kind | null {
    if (shape.same(shapeNothing)) return kindVoid;
    if (shape.same(shapeCount)) return kindUInt32;
    if (shape.same(shapeOrder)) return kindInt32;
    if (shape.same(shapeTruth)) return kindBoolean;
    return shape.same(shapeText) ? kindString : null;
}

// The type of what is inside of a value of this type.
function valueIn(types: Types, type: TypeId): TypeId { return types.argument(type, insideAt(types.kind(type)) ?? 0); }

// The type that a shape stands for. `base` is the receiver, or the type in front of a member without one.
function formed(context: mut<Context>, shape: Shape, base: TypeId): TypeId {
    const plain = plainKind(shape);
    if (plain !== null) return context.headers.types().existingPrimitive(plain);
    if (shape.same(shapeNumber)) return base;
    if (shape.same(shapePosition)) return context.headers.editTypes().library(kindPosition, new IdList<TypeRow>());
    if (shape.same(shapeByteView)) {
        const byte = context.headers.types().existingPrimitive(kindUInt8);
        return applied(context, kindSlice, byte);
    }
    if (shape.same(shapeTexts) || shape.same(shapeBytes)) {
        const element = context.headers.types().existingPrimitive(shape.same(shapeTexts) ? kindString : kindUInt8);
        return applied(context, kindList, element);
    }
    const inside = context.headers.types().argument(base, 0);
    if (shape.same(shapeKey)) return inside;
    if (shape.same(shapeInside)) return valueIn(context.headers.types(), base);
    if (shape.same(shapeSlice)) return applied(context, kindSlice, inside);
    if (shape.same(shapeOwner)) return applied(context, kindShared, inside);
    if (shape.same(shapeObserver)) return applied(context, kindWeak, inside);
    if (shape.same(shapeGuard)) return applied(context, kindGuard, inside);
    throw new Error("Unknown shape");
}

function resulting(context: mut<Context>, result: Result, base: TypeId, node: NodeId, reports: mut<Reports>): TypeId | null {
    const type = formed(context, result.shape, base);
    return result.absent ? optional(context, type, node, reports) : type;
}

export class ResourceMember implements ImplicitlyCopyable {
    readonly offer: Offer;
    readonly receiver: ExpressionId;

    constructor(offer: Offer, receiver: ExpressionId) {
        this.offer = offer;
        this.receiver = receiver;
    }
}

// A value that is computed when a property is read, such as the number of elements of a list.
export function property(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, member: ResourceMember,
    reports: mut<Reports>): ExpressionId | null {
    const offer = member.offer;
    const type = rows.expressions.at(member.receiver).type;
    const result = resulting(context, offer.result, type, node, reports);
    if (result === null) return null;
    let inputs = new IdList<TypedExpression>();
    inputs.append(member.receiver);
    const call = rows.resource(offer.operation, type, inputs, null);
    return rows.expression(node, result, call);
}

// What the written inputs have to be.
class Expected implements ImplicitlyCopyable {
    private readonly first: Destination | null;
    private readonly second: Destination | null;

    constructor(first: Destination | null, second: Destination | null) {
        this.first = first;
        this.second = second;
    }

    at(position: uint32): Destination | null { return position === 0 ? this.first : this.second; }
}

// What stands in front of a member: a value, or the name of a type.
class Subject implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly node: NodeId;
    readonly receiver: ExpressionId | null;

    constructor(type: TypeId, node: NodeId, receiver: ExpressionId | null) {
        this.type = type;
        this.node = node;
        this.receiver = receiver;
    }
}

// The type of values that is written here.
function argumentAt(context: mut<Context>, argument: NodeId, reports: mut<Reports>): TypeId | null {
    if (!resolve(context, argument, reports)) return null;
    const inside = context.headers.typeAt(argument);
    if (inside === null) return null;
    if (!context.headers.types().kind(inside).same(kindVoid)) return inside;
    reports.report(Finding.plain(issueSIG01, context.bindings.syntax().span(argument), null));
    return null;
}

// An operation with its receiver. The values that it takes come later.
export class ResourceUse implements ImplicitlyCopyable {
    private readonly operation: BuiltIn;
    // The type that the operation works on.
    private readonly type: TypeId;
    private readonly result: TypeId;
    private readonly receiver: ExpressionId | null;
    private readonly inputs: Expected;

    private constructor(operation: BuiltIn, type: TypeId, result: TypeId, receiver: ExpressionId | null,
        inputs: Expected) {
        this.operation = operation;
        this.type = type;
        this.result = result;
        this.receiver = receiver;
        this.inputs = inputs;
    }

    // A new map or a new set is empty. `target` is the name with its type arguments.
    static collection(context: mut<Context>, target: NodeId, value: CoreDeclaration, reports: mut<Reports>): ResourceUse | null {
        const operation = creation(value);
        if (operation === null) throw new Error("Expected a map or a set");
        let actuals = new IdList<TypeRow>();
        for (let position: uint32 = 1; position <= value.arity(); position += 1) {
            const argument = context.bindings.syntax().child(target, position);
            const inside = argumentAt(context, argument, reports);
            if (inside === null) return null;
            if (position === 1 && !isKey(context.headers.types().kind(inside))) {
                const syntax = context.bindings.syntax();
                reports.report(Finding.plain(issueMAP01, syntax.span(argument), syntax.span(syntax.child(target, 0))));
                return null;
            }
            actuals.append(inside);
        }
        const type = context.headers.editTypes().library(libraryKind(value), actuals);
        return new ResourceUse(operation, type, type, null, new Expected(null, null));
    }

    // `target` is the name with its one type argument.
    static construct(context: mut<Context>, target: NodeId, value: CoreDeclaration, reports: mut<Reports>): ResourceUse | null {
        const operation = creation(value);
        if (operation === null) throw new Error("Expected a resource with a constructor");
        const argument = context.bindings.syntax().child(target, 1);
        const inside = argumentAt(context, argument, reports);
        if (inside === null) return null;
        const syntax = context.bindings.syntax();
        const kind = context.headers.types().kind(inside);
        if (operation.same(builtAtomic) && !atomicDomain(kind)) {
            const name = syntax.child(target, 0);
            reports.report(Finding.plain(issueRESOURCE01, syntax.span(argument), syntax.span(name)));
            return null;
        }
        const type = applied(context, libraryKind(value), inside);
        return new ResourceUse(operation, type, type, null, new Expected(Destination.builtIn(inside), null));
    }

    static member(context: mut<Context>, rows: TypedRows, target: ResourceMember, reports: mut<Reports>): ResourceUse | null {
        const base = rows.expressions.at(target.receiver);
        const types = context.headers.types();
        const site = context.bindings.syntax().span(base.node);
        const copying = target.offer.operation.same(builtResize) ? explicitCopy : target.offer.operation.same(builtGet) ? implicitCopy : null;
        if (copying !== null && !supportsCopy(types, valueIn(types, base.type), copying, reports, site)) {
            if (!reports.stopped()) reports.report(Finding.plain(issueCAP04, site, null));
            return null;
        }
        return ResourceUse.of(context, target.offer, new Subject(base.type, base.node, target.receiver), reports);
    }

    // A member of a type name. `name` is the node of the member.
    static named(context: mut<Context>, owner: CoreDeclaration, offer: Offer, name: NodeId, reports: mut<Reports>): ResourceUse | null {
        const kind = owner.isScalar() ? new Kind(scalarDomain(owner)) : kindString;
        const type = context.headers.types().existingPrimitive(kind);
        return ResourceUse.of(context, offer, new Subject(type, name, null), reports);
    }

    private static of(context: mut<Context>, offer: Offer, subject: Subject, reports: mut<Reports>): ResourceUse | null {
        const type = subject.type;
        const result = resulting(context, offer.result, type, subject.node, reports);
        if (result === null) return null;
        const first = offer.input(0);
        const second = offer.input(1);
        const one = first === null ? null : Destination.builtIn(formed(context, first, type));
        const two = second === null ? null : Destination.builtIn(formed(context, second, type));
        return new ResourceUse(offer.operation, type, result, subject.receiver, new Expected(one, two));
    }

    destination(position: uint32): Destination {
        const input = this.inputs.at(position);
        if (input === null) throw new Error("Operation without this argument");
        return input;
    }

    // An operation that changes its receiver needs it for itself.
    private admits(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, reports: mut<Reports>): boolean {
        const id = this.receiver;
        const mode = this.operation.inputs.at(0);
        if (id === null || !mode.mutable()) return true;
        const value: TypedExpression = rows.expressions.at(id);
        if (!Grant.argument(mode, value.type, null).accepts(context, rows, value, reports)) return false;
        const site = context.bindings.syntax().span(node);
        context.flow.exclusive(rows, id, site, reports);
        return true;
    }

    // The written input at this position as the operation takes it, or null.
    private taken(context: mut<Context>, rows: mut<TypedRows>, position: uint32, given: ExpressionId,
        reports: mut<Reports>): ExpressionId | null {
        const input = this.destination(position);
        const slot = this.receiver === null ? position : position + 1;
        const mode = passing(context.headers.types(), this.operation, this.type, slot);
        const grant = mode.owned() ? Grant.binding(mode, input.type) : Grant.argument(mode, input.type, null);
        const id = shown(context, rows, grant, given, reports);
        const value: TypedExpression = rows.expressions.at(id);
        if (is<Faulty>(value.meaning) || !input.fits(context, value.node, value.type, reports)
            || !grant.accepts(context, rows, value, reports) || !settled(context, rows, id, reports)) return null;
        return id;
    }

    // The last written input comes first in `given`.
    apply(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>): ExpressionId | null {
        let sound = this.admits(context, rows, node, reports);
        const written = given.count();
        let inputs = new IdList<TypedExpression>();
        const receiver = this.receiver;
        if (receiver !== null) inputs.append(receiver);
        for (let position: uint32 = 0; position < written && !reports.stopped(); position += 1) {
            const id = this.taken(context, rows, position, given.pop(), reports);
            if (id === null) sound = false;
            else inputs.append(id);
        }
        if (!sound || reports.stopped() || (this.operation.effect.lends && !inside(context, rows, node, inputs, reports))) return null;
        const last = written === 0 ? null : this.destination(written - 1).type;
        const call = rows.resource(this.operation, this.type, inputs, last);
        return rows.expression(node, this.result, call);
    }
}

// The offer behind a member of a type name, or a report.
export function namedOffer(context: Context, owner: CoreDeclaration, name: NodeId, reports: mut<Reports>): Offer | null {
    const syntax = context.bindings.syntax();
    const offer = offeredByName(owner, spelling(syntax, name));
    if (offer === null) reports.report(Finding.plain(issueFIELD04, syntax.span(name), null));
    return offer;
}
