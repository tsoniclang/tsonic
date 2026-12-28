import { atomicPayload } from "../../signatures/inputs/atomic.js";
import { atomicValues, type OrderChoice } from "../../types/builtins/orders.js";
import { orderDestination, orders } from "./orders.js";
import { IdList } from "../../base/identity/list.js";
import { issueCAP04, issueRESOURCE01, issueSIG01, issueMAP01, issuePATTERN04 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { CoreDeclaration } from "../../names/declarations/core.js";
import { spelling } from "../../names/declarations/declaration.js";
import { type Primitive, primAllocate, primCapacity, primPut, primRead, primEdit, primTake, primEnd,
    primTransfer, primSlide, primFree, primEnclose, primOpen, primExclusive, primAccess,
    primInspect,
    libraryAtomic, libraryMutex, libraryShared, libraryMap, librarySet } from "../../names/declarations/standard.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { Arrow, Conditional, Unary } from "../../syntax/nodes/expression.js";
import { unaryGroupedExpression } from "../../syntax/tokens/operation-roles.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { Kind, kindAbsence, kindBoolean, kindGuard, kindInt32, kindList, kindPosition, kindShared, kindString,
    kindRegExp, kindMatch, kindSequence, kindCallable, kindUInt8, kindUInt16, kindUInt32, kindVoid, kindWeak, libraryKind, scalarDomain, kindSlice, insideAt } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { builtBlockAllocate, builtBlockCapacity, builtBlockPut, builtBlockRead, builtBlockEdit,
    builtBlockTake, builtBlockEnd, builtBlockTransfer, builtBlockSlide, builtBlockFree,
    builtCellEnclose, builtCellOpen, builtCellExclusive, builtCellAccess, builtCellInspect,
    type BuiltIn, builtAtomic, builtWordInit, builtMutex, builtResize, builtShared, builtMap, builtSet, builtRegExp,
    builtGet, builtHalves, builtReplaceValue } from "../../types/builtins/operations.js";
import { isKey, passing } from "../../types/relations/keys.js";
import { explicitCopy, supportsCopy, implicitCopy } from "../../types/relations/relations.js";
import { ownedPassing, ParameterList, readPassing, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { settled } from "../closures/callables.js";
import type { Context } from "../context/context.js";
import { Arrival, type ExpressionId, Faulty, Payload, type TypedExpression } from "../rows/expressions.js";
import { Rights } from "../rows/field-rows.js";
import { Destination } from "../places/findings.js";
import { unknownName } from "../places/missing.js";
import { type Form, looking, type Offer, offeredByName, type Result, type Shape, shapeBytes, shapeCount, shapeCode8, shapeCode16, shapeGuard, shapeInside, shapeNothing,
    shapeNumber, shapeObserver, shapeOrder, shapeOwner, shapePosition, shapeText, shapeTexts, shapeTruth, shapeByteView,
    shapeSlice, shapeKey, shapePattern, shapeMatch, shapeMatches, shapeRewriter } from "../rows/offers.js";
import { writtenType } from "../inputs/static.js";
import { Grant } from "../places/transfers.js";
import { shown } from "../inference/interfaces.js";
import { inside } from "../values/slices.js";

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
    if (shape.same(shapeCode8)) return kindUInt8;
    if (shape.same(shapeCode16)) return kindUInt16;
    if (shape.same(shapeOrder)) return kindInt32;
    if (shape.same(shapeTruth)) return kindBoolean;
    return shape.same(shapeText) ? kindString : null;
}

// The type of what is inside of a value of this type.
function valueIn(types: Types, type: TypeId): TypeId { return types.argument(type, insideAt(types.kind(type)) ?? 0); }

function namedKind(shape: Shape): Kind | null {
    if (shape.same(shapePosition)) return kindPosition;
    if (shape.same(shapePattern)) return kindRegExp;
    return shape.same(shapeMatch) ? kindMatch : null;
}

function matchType(context: mut<Context>): TypeId { return context.headers.editTypes().library(kindMatch, new IdList<TypeRow>()); }

// `(match: Match) => string`.
function rewriter(context: mut<Context>): TypeId {
    const text = context.headers.types().existingPrimitive(kindString);
    let inputs = new ParameterList();
    const match = matchType(context);
    inputs.append(match, readPassing);
    const owned = context.headers.types().ownedBinding();
    return context.headers.editTypes().callable(inputs, text, owned);
}

// The type that a shape stands for. `base` is the receiver, or the type in front of a member without one.
function formed(context: mut<Context>, shape: Shape, base: TypeId): TypeId {
    const plain = plainKind(shape);
    if (plain !== null) return context.headers.types().existingPrimitive(plain);
    if (shape.same(shapeNumber)) return base;
    const named = namedKind(shape);
    if (named !== null) return context.headers.editTypes().library(named, new IdList<TypeRow>());
    if (shape.same(shapeMatches)) {
        const match = matchType(context);
        return applied(context, kindSequence, match);
    }
    if (shape.same(shapeRewriter)) return rewriter(context);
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
    const call = rows.resource(offer.form.operation, type, inputs, null);
    return rows.expression(node, result, call);
}

// What the written inputs have to be.
class Expected implements ImplicitlyCopyable {
    private readonly first: Destination | null;
    private readonly second: Destination | null;
    private readonly third: Destination | null;

    constructor(first: Destination | null, second: Destination | null, third: Destination | null) {
        this.first = first;
        this.second = second;
        this.third = third;
    }

    at(position: uint32): Destination | null {
        if (position === 2 && this.third !== null) return this.third;
        return position === 0 ? this.first : this.second;
    }
}

// An operation, with the types of what is written for it.
class Work implements ImplicitlyCopyable {
    readonly operation: BuiltIn;
    readonly inputs: Expected;

    constructor(operation: BuiltIn, inputs: Expected) {
        this.operation = operation;
        this.inputs = inputs;
    }
}

// The operation behind a member, and what it is for other types of the inputs.
class Works implements ImplicitlyCopyable {
    readonly first: Work;
    readonly other: Work | null;
    readonly last: Work | null;

    constructor(first: Work, other: Work | null, last: Work | null) {
        this.first = first;
        this.other = other;
        this.last = last;
    }

    static one(operation: BuiltIn, inputs: Expected): Works { return new Works(new Work(operation, inputs), null, null); }
}

function workOf(context: mut<Context>, form: Form, type: TypeId): Work {
    const first = form.input(0);
    const second = form.input(1);
    if (atomicValues(form.operation) !== null) {
        const value = Destination.value(context.headers.types().argument(type, 0), null);
        return new Work(form.operation, new Expected(first === null ? null : value, second === null ? null : value, null));
    }
    const one = first === null ? null : Destination.builtIn(formed(context, first, type));
    const two = second === null ? null : Destination.builtIn(formed(context, second, type));
    return new Work(form.operation, new Expected(one, two, null));
}

// Whether an arrow function is written here, also in one arm of a choice.
function writesFunction(syntax: Syntax, node: NodeId): boolean {
    let pending = new IdList<Node>();
    pending.append(node);
    while (pending.count() !== 0) {
        const at = pending.pop();
        const form = syntax.production(at);
        if (is<Arrow>(form)) return true;
        if (is<Unary>(form) && form.operator.same(unaryGroupedExpression)) pending.append(form.operand.of(at));
        if (!is<Conditional>(form)) continue;
        pending.append(form.consequent.of(at));
        pending.append(form.alternative.of(at));
    }
    return false;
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
export function argumentAt(context: mut<Context>, argument: NodeId, head: NodeId, reports: mut<Reports>): TypeId | null {
    const inside = writtenType(context, argument, head, null, reports);
    if (inside === null) return null;
    if (!context.headers.types().kind(inside).same(kindVoid)) return inside;
    reports.report(Finding.plain(issueSIG01, context.bindings.syntax().span(argument), null));
    return null;
}

// What is written at one position.
class Written implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly value: ExpressionId;

    constructor(position: uint32, value: ExpressionId) {
        this.position = position;
        this.value = value;
    }
}

function inputAt(work: Work, position: uint32): Destination {
    const input = work.inputs.at(position);
    if (input === null) throw new Error("Operation without this argument");
    return input;
}

// What was known of the value in the place. Nothing is known of the new one.
function replaced(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, place: ExpressionId, reports: mut<Reports>): TypeId | null {
    const view = context.flow.current(rows, place);
    context.flow.exclusive(rows, place, context.bindings.syntax().span(node), reports);
    return view;
}

// An operation with its receiver. The values that it takes come later.
function carrierOperation(primitive: Primitive): BuiltIn {
    if (primitive.same(primAllocate)) return builtBlockAllocate;
    if (primitive.same(primCapacity)) return builtBlockCapacity;
    if (primitive.same(primPut)) return builtBlockPut;
    if (primitive.same(primRead)) return builtBlockRead;
    if (primitive.same(primEdit)) return builtBlockEdit;
    if (primitive.same(primTake)) return builtBlockTake;
    if (primitive.same(primEnd)) return builtBlockEnd;
    if (primitive.same(primTransfer)) return builtBlockTransfer;
    if (primitive.same(primSlide)) return builtBlockSlide;
    if (primitive.same(primFree)) return builtBlockFree;
    if (primitive.same(primEnclose)) return builtCellEnclose;
    if (primitive.same(primOpen)) return builtCellOpen;
    if (primitive.same(primExclusive)) return builtCellExclusive;
    if (primitive.same(primAccess)) return builtCellAccess;
    if (primitive.same(primInspect)) return builtCellInspect;
    throw new Error("Expected a storage or interior operation");
}

export class ResourceUse implements ImplicitlyCopyable {
    private readonly works: Works;
    // The type that the operation works on.
    private readonly type: TypeId;
    private readonly result: TypeId;
    private readonly receiver: ExpressionId | null;
    private readonly staticOrders: OrderChoice | null;

    private constructor(works: Works, type: TypeId, result: TypeId, receiver: ExpressionId | null, staticOrders: OrderChoice | null) {
        this.works = works;
        this.type = type;
        this.result = result;
        this.receiver = receiver;
        this.staticOrders = staticOrders;
    }

    static carrier(context: mut<Context>, primitive: Primitive, element: TypeId): ResourceUse {
        const operation = carrierOperation(primitive);
        const type = applied(context, new Kind(primitive.carrier), element);
        const size = context.headers.types().existingPrimitive(kindUInt32);
        const making = primitive.same(primAllocate) || primitive.same(primEnclose);
        const taking = primitive.same(primTake) || primitive.same(primOpen);
        const result = making ? type : primitive.same(primCapacity) ? size
            : taking || operation.effect.lends ? element : context.headers.types().existingPrimitive(kindVoid);
        const first = primitive.same(primEnclose) ? element : primitive.same(primAllocate) ? size : type;
        const third = primitive.same(primPut) ? element : primitive.same(primTransfer) ? type : null;
        const inputs = new Expected(Destination.builtIn(first), Destination.builtIn(size), third === null ? null : Destination.builtIn(third));
        return new ResourceUse(Works.one(operation, inputs), type, result, null, null);
    }

    // A Word operation has only runtime inputs here. Its orders came from the type arguments.
    static word(operation: BuiltIn, type: TypeId, element: TypeId, result: TypeId, choice: OrderChoice | null): ResourceUse {
        const first = operation.same(builtWordInit) ? element : type;
        const inputs = new Expected(Destination.builtIn(first), Destination.builtIn(element), null);
        return new ResourceUse(Works.one(operation, inputs), type, result, null, choice);
    }

    // `replace(place, value)`. `type` is the type of the place.
    static replacing(type: TypeId): ResourceUse {
        const input = Destination.builtIn(type);
        return new ResourceUse(Works.one(builtReplaceValue, new Expected(input, input, null)), type, type, null, null);
    }

    // `new RegExp(text, flags)`.
    static pattern(context: mut<Context>): ResourceUse {
        const text = Destination.builtIn(context.headers.types().existingPrimitive(kindString));
        const type = context.headers.editTypes().library(kindRegExp, new IdList<TypeRow>());
        return new ResourceUse(Works.one(builtRegExp, new Expected(text, text, null)), type, type, null, null);
    }

    // A new map or a new set is empty. `target` is the name with its type arguments.
    static collection(context: mut<Context>, target: NodeId, value: CoreDeclaration, reports: mut<Reports>): ResourceUse | null {
        const operation = creation(value);
        if (operation === null) throw new Error("Expected a map or a set");
        const head = context.bindings.syntax().child(target, 0);
        let actuals = new IdList<TypeRow>();
        for (let position: uint32 = 1; position <= value.arity(); position += 1) {
            const argument = context.bindings.syntax().child(target, position);
            const inside = argumentAt(context, argument, head, reports);
            if (inside === null) return null;
            if (position === 1 && !isKey(context.headers.types().kind(inside))) {
                const syntax = context.bindings.syntax();
                reports.report(Finding.plain(issueMAP01, syntax.span(argument), syntax.span(head)));
                return null;
            }
            actuals.append(inside);
        }
        const type = context.headers.editTypes().library(libraryKind(value), actuals);
        return new ResourceUse(Works.one(operation, new Expected(null, null, null)), type, type, null, null);
    }

    // `target` is the name with its one type argument.
    static construct(context: mut<Context>, target: NodeId, value: CoreDeclaration, reports: mut<Reports>): ResourceUse | null {
        const operation = creation(value);
        if (operation === null) throw new Error("Expected a resource with a constructor");
        const head = context.bindings.syntax().child(target, 0);
        const argument = context.bindings.syntax().child(target, 1);
        const inside = argumentAt(context, argument, head, reports);
        if (inside === null) return null;
        const syntax = context.bindings.syntax();
        if (operation.same(builtAtomic) && !atomicPayload(context.bindings, context.headers.types(), inside)) {
            const name = syntax.child(target, 0);
            reports.report(Finding.plain(issueRESOURCE01, syntax.span(argument), syntax.span(name)));
            return null;
        }
        const type = applied(context, libraryKind(value), inside);
        return new ResourceUse(Works.one(operation, new Expected(Destination.builtIn(inside), null, null)), type, type, null, null);
    }

    static member(context: mut<Context>, rows: TypedRows, target: ResourceMember, reports: mut<Reports>): ResourceUse | null {
        const base = rows.expressions.at(target.receiver);
        const types = context.headers.types();
        const site = context.bindings.syntax().span(base.node);
        const operation = target.offer.form.operation;
        const copying = operation.same(builtResize) ? explicitCopy : operation.same(builtGet) ? implicitCopy : null;
        const copies = copying === null || supportsCopy(types, valueIn(types, base.type), copying, reports, site);
        if (reports.stopped()) return null;
        if (!copies && operation.same(builtResize)) {
            reports.report(Finding.plain(issueCAP04, site, null));
            return null;
        }
        return ResourceUse.of(context, copies ? target.offer : looking, new Subject(base.type, base.node, target.receiver), reports);
    }

    // A member of a value whose call names a number type.
    static counted(context: mut<Context>, rows: TypedRows, target: ResourceMember, number: TypeId, reports: mut<Reports>): ResourceUse | null {
        const base = rows.expressions.at(target.receiver);
        return ResourceUse.of(context, target.offer, new Subject(number, base.node, target.receiver), reports);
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
        const work = workOf(context, offer.form, type);
        const second = offer.other;
        const third = offer.last;
        const other = second === null ? null : workOf(context, second, type);
        const last = third === null ? null : workOf(context, third, type);
        return new ResourceUse(new Works(work, other, last), type, result, subject.receiver, null);
    }

    // The type that is expected of the argument at this node, before it is known.
    expected(context: Context, node: NodeId, position: uint32): Destination {
        const values = this.staticOrders === null ? atomicValues(this.works.first.operation) : null;
        if (values !== null && position >= values) return orderDestination(context);
        const input = inputAt(this.works.first, position);
        const other = this.works.other === null ? null : inputAt(this.works.other, position);
        if (other === null || !context.headers.types().kind(other.type).same(kindCallable)) return input;
        return writesFunction(context.bindings.syntax(), node) ? other : input;
    }

    // Whether each input that this work takes in another way than the first one is of that kind.
    // The last written input comes first in `given`.
    private suits(context: Context, rows: TypedRows, work: Work, given: IdList<TypedExpression>): boolean {
        const types = context.headers.types();
        const count = given.count();
        for (let position: uint32 = 0; position < count; position += 1) {
            const wanted = inputAt(work, position).type;
            if (wanted.same(inputAt(this.works.first, position).type)) continue;
            if (!types.kind(rows.expressions.at(given.at(count - 1 - position)).type).same(types.kind(wanted))) return false;
        }
        return true;
    }

    private chosen(context: Context, rows: TypedRows, given: IdList<TypedExpression>): Work {
        const works = this.works;
        const other = works.other;
        if (other !== null && this.suits(context, rows, other, given)) return other;
        const last = works.last;
        return last !== null && this.suits(context, rows, last, given) ? last : works.first;
    }

    // An operation that changes its receiver needs it for itself.
    private admits(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, reports: mut<Reports>): boolean {
        const id = this.receiver;
        const mode = this.works.first.operation.inputs.at(0);
        if (id === null || !mode.mutable()) return true;
        const value: TypedExpression = rows.expressions.at(id);
        if (!Grant.argument(mode, value.type, null).accepts(context, rows, value, reports)) return false;
        const site = context.bindings.syntax().span(node);
        context.flow.exclusive(rows, id, site, reports);
        return true;
    }

    // The written input at this position as the operation takes it, or null.
    private taken(context: mut<Context>, rows: mut<TypedRows>, work: Work, place: Written,
        reports: mut<Reports>): ExpressionId | null {
        const position = place.position;
        const input = inputAt(work, position);
        const slot = this.receiver === null ? position : position + 1;
        const mode = passing(context.headers.types(), work.operation, this.type, slot);
        const grant = mode.owned() ? Grant.binding(mode, input.type) : Grant.argument(mode, input.type, null);
        const id = shown(context, rows, grant, place.value, reports);
        const value: TypedExpression = rows.expressions.at(id);
        if (is<Faulty>(value.meaning) || !input.fits(context, rows, value.node, value, reports)
            || !grant.accepts(context, rows, value, reports)) return null;
        return mode.mutable() || settled(context, rows, id, reports) ? id : null;
    }

    // The last written input comes first in `given`.
    apply(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>): ExpressionId | null {
        const work = this.chosen(context, rows, given);
        const halves = context.halves;
        if (work.operation.same(builtHalves) && (halves === null || !halves.same(node))) {
            reports.report(Finding.plain(issuePATTERN04, context.bindings.syntax().span(node), null));
            return null;
        }
        let sound = this.admits(context, rows, node, reports);
        const values = this.staticOrders === null ? atomicValues(work.operation) : null;
        const written = values ?? given.count();
        let inputs = new IdList<TypedExpression>();
        const receiver = this.receiver;
        if (receiver !== null) inputs.append(receiver);
        for (let position: uint32 = 0; position < written && !reports.stopped(); position += 1) {
            const id = this.taken(context, rows, work, new Written(position, given.pop()), reports);
            if (id === null) sound = false;
            else inputs.append(id);
        }
        if (!sound || reports.stopped() || (work.operation.effect.lends && !inside(context, rows, node, inputs, reports))) return null;
        const view = work.operation.replaces() ? replaced(context, rows, node, inputs.at(0), reports) : null;
        const last = written === 0 ? null : new Arrival(inputAt(work, written - 1).type, view);
        let call = rows.resource(work.operation, this.type, inputs, last);
        call.orders = this.staticOrders;
        if (values !== null) {
            const choice = orders(context, rows, work.operation, given, reports);
            if (choice === null) return null;
            call.orders = choice;
        }
        const result = rows.expression(node, this.result, call);
        // A function that can change a capture stays one.
        if (work.operation.replaces() && rows.changes(inputs.at(0))) rows.change(result);
        return result;
    }
}

// The offer behind a member of a type name, or a report.
export function namedOffer(context: Context, owner: CoreDeclaration, name: NodeId, reports: mut<Reports>): Offer | null {
    const syntax = context.bindings.syntax();
    const offer = offeredByName(owner, spelling(syntax, name));
    if (offer === null) reports.report(unknownName(syntax, name, null));
    return offer;
}
