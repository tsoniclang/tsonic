import { atomicPayload } from "../../signatures/inputs/atomic.js";
import { atomicValues, type OrderChoice } from "../../types/builtins/orders.js";
import { orderDestination, orders } from "./orders.js";
import { IdList } from "../../base/identity/list.js";
import { issueCAP04, issueRESOURCE01, issueSIG01, issuePATTERN04 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { CoreDeclaration } from "../../names/declarations/core.js";
import { type Primitive, primAllocate, primCapacity, primPut, primRead, primEdit, primTake, primEnd, primTransfer, primSlide, primFree,
    primEnclose, primOpen, primExclusive, primAccess, primInspect, libraryAtomic, libraryMutex, libraryShared } from "../../names/declarations/standard.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Kind, kindAbsence, kindBoolean, kindGuard, kindShared, kindString, kindUInt8, kindUInt16, kindUInt32, kindVoid, kindWeak,
    libraryKind, kindSlice } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { builtBlockAllocate, builtBlockCapacity, builtBlockPut, builtBlockRead, builtBlockEdit, builtBlockTake, builtBlockEnd,
    builtBlockTransfer, builtBlockSlide, builtBlockFree, builtCellEnclose, builtCellOpen, builtCellExclusive, builtCellAccess,
    builtCellInspect, type BuiltIn, builtAtomic, builtWordInit, builtMutex, builtResize, builtShared, builtHalves, builtReplaceValue } from "../../types/builtins/operations.js";
import { explicitCopy, supportsCopy } from "../../types/relations/relations.js";
import { ownedPassing, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { settled } from "../closures/callables.js";
import type { Context } from "../context/context.js";
import { Arrival, type ExpressionId, Faulty, Payload, type TypedExpression } from "../rows/expressions.js";
import { Rights } from "../rows/field-rows.js";
import { Destination } from "../places/findings.js";
import { type Form, type Offer, type Result, type Shape, shapeCount, shapeCode8, shapeCode16, shapeGuard, shapeInside, shapeNothing,
    shapeNumber, shapeObserver, shapeOwner, shapeText, shapeTruth, shapeSlice } from "../rows/offers.js";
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
    if (shape.same(shapeTruth)) return kindBoolean;
    return shape.same(shapeText) ? kindString : null;
}

// The type that a shape stands for. `base` is the receiver, or the type in front of a member without one.
function formed(context: mut<Context>, shape: Shape, base: TypeId): TypeId {
    const plain = plainKind(shape);
    if (plain !== null) return context.headers.types().existingPrimitive(plain);
    if (shape.same(shapeNumber)) return base;
    const inside = context.headers.types().argument(base, 0);
    if (shape.same(shapeInside)) return inside;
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

// The receiver of a member.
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
    private readonly work: Work;
    // The type that the operation works on.
    private readonly type: TypeId;
    private readonly result: TypeId;
    private readonly receiver: ExpressionId | null;
    private readonly staticOrders: OrderChoice | null;

    private constructor(work: Work, type: TypeId, result: TypeId, receiver: ExpressionId | null, staticOrders: OrderChoice | null) {
        this.work = work;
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
        return new ResourceUse(new Work(operation, inputs), type, result, null, null);
    }

    // A Word operation has only runtime inputs here. Its orders came from the type arguments.
    static word(operation: BuiltIn, type: TypeId, element: TypeId, result: TypeId, choice: OrderChoice | null): ResourceUse {
        const first = operation.same(builtWordInit) ? element : type;
        const inputs = new Expected(Destination.builtIn(first), Destination.builtIn(element), null);
        return new ResourceUse(new Work(operation, inputs), type, result, null, choice);
    }

    // `replace(place, value)`. `type` is the type of the place.
    static replacing(type: TypeId): ResourceUse {
        const input = Destination.builtIn(type);
        return new ResourceUse(new Work(builtReplaceValue, new Expected(input, input, null)), type, type, null, null);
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
        return new ResourceUse(new Work(operation, new Expected(Destination.builtIn(inside), null, null)), type, type, null, null);
    }

    static member(context: mut<Context>, rows: TypedRows, target: ResourceMember, reports: mut<Reports>): ResourceUse | null {
        const base = rows.expressions.at(target.receiver);
        const types = context.headers.types();
        const site = context.bindings.syntax().span(base.node);
        const operation = target.offer.form.operation;
        if (operation.same(builtResize)) {
            const copies = supportsCopy(types, types.argument(base.type, 0), explicitCopy, reports, site);
            if (reports.stopped()) return null;
            if (!copies) {
                reports.report(Finding.plain(issueCAP04, site, null));
                return null;
            }
        }
        return ResourceUse.of(context, target.offer, new Subject(base.type, base.node, target.receiver), reports);
    }

    // A member of a value whose call names a number type.
    static counted(context: mut<Context>, rows: TypedRows, target: ResourceMember, number: TypeId, reports: mut<Reports>): ResourceUse | null {
        const base = rows.expressions.at(target.receiver);
        return ResourceUse.of(context, target.offer, new Subject(number, base.node, target.receiver), reports);
    }

    private static of(context: mut<Context>, offer: Offer, subject: Subject, reports: mut<Reports>): ResourceUse | null {
        const type = subject.type;
        const result = resulting(context, offer.result, type, subject.node, reports);
        if (result === null) return null;
        const work = workOf(context, offer.form, type);
        return new ResourceUse(work, type, result, subject.receiver, null);
    }

    // The type that is expected of the argument at this node, before it is known.
    expected(context: Context, position: uint32): Destination {
        const values = this.staticOrders === null ? atomicValues(this.work.operation) : null;
        if (values !== null && position >= values) return orderDestination(context);
        return inputAt(this.work, position);
    }

    // An operation that changes its receiver needs it for itself.
    private admits(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, reports: mut<Reports>): boolean {
        const id = this.receiver;
        const mode = this.work.operation.inputs.at(0);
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
        const mode = work.operation.inputs.at(slot);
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
        const work = this.work;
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
