import { runtimeEmptyChange } from "../../runtime/catalog.js";
import { whichConstructor } from "../adapters/apply.js";
import { objectOrigins } from "../frame/origins.js";
import { activeConstructor } from "./fields.js";
import { runtimeNoobject } from "../../runtime/catalog.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { DeliveryKey } from "@core/storage/key";
import { Error, is, type mut, type uint32, ImplicitlyCopyable } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { kindCallable, kindInterface, kindSlice } from "@types/domains/domains";
import { readPassing, type TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../../platform/format.js";
import { type Expression, receiver, Subscript } from "../../tree/expression.js";
import {
    intrinsicAny,
    intrinsicOptional,
    intrinsicRebind,
    intrinsicTypeOf,
    intrinsicUInt32,
} from "../../tree/intrinsic.js";
import { type Method, StructField } from "../../tree/item.js";
import { absent } from "../../tree/literal.js";
import {
    type ExpressionId,
    placeType,
    integer,
    invoke,
    invoke0,
    invoke1,
    invoke2,
    invoke3,
    typeValue,
    load,
    member,
    reference,
    shown,
} from "../frame/expression.js";
import { heldRead, holding, rebound } from "../frame/held.js";
import type { Link } from "../frame/link.js";
import { Associated, OriginOfPlaces, originRead, Type, SignatureInput, conventionRead } from "../../tree/type.js";
import {
    ownReads,
    usesOrigin,
    changesLoans,
    contentType,
    pointerTo,
    readFrom,
    readsLoans,
    valueType,
} from "./typing.js";

// Lowering §29.1. A closed local read carries its actual receiver, with the origin of the view.

function field(count: uint32, ordinal: uint32): string {
    return count === 1 ? "subject" : concat("subject_", decimal(ordinal));
}

function receiverType(link: mut<Link>, concrete: TypeId, optional: boolean): Id<Type> {
    const slice = link.program.types.kind(concrete).same(kindSlice);
    const item = slice ? contentType(link, concrete, readPassing) : valueType(link, concrete);
    const view = slice ? item : pointerTo(link, item, false);
    return optional ? link.typeOf1(intrinsicOptional, view) : view;
}

export function receiverFields(
    link: mut<Link>,
    type: TypeId,
    fields: mut<IdList<StructField>>,
    codeName: string,
): void {
    const rows = link.names.callables.of(type);
    const count = rowCount(rows);
    if (count !== 1) {
        const number = link.plain(intrinsicUInt32);
        fields.append(link.tree.fields.add(new StructField(codeName, number)));
    }
    link.inside = true;
    for (let i: uint32 = 0; i < count; i += 1) {
        const row = rowAt(rows, i);
        const target = row.target;
        if (!is<Id<DeliveryKey>>(target)) {
            throw new Error("An interface receiver needs a delivery");
        }
        const concrete = link.program.delivery(target).concrete;
        const view = receiverType(link, concrete, count !== 1);
        const form = objectOrigins(link, type, view, null);
        fields.append(link.tree.fields.add(new StructField(field(count, row.number), form)));
    }
    link.inside = false;
}

export function receiverConstructors(
    link: mut<Link>,
    type: TypeId,
    fields: IdList<StructField>,
    methods: mut<IdList<Method>>,
): void {
    const rows = link.names.callables.of(type);
    const count = rowCount(rows);
    for (let i: uint32 = 0; i < count; i += 1) {
        const number = rowAt(rows, i).number;
        const concrete = link.layout.views.subject(type, i);
        link.inside = true;
        const view = receiverType(link, concrete, false);
        const form = objectOrigins(link, type, view, null);
        link.inside = false;
        const make = activeConstructor(
            link,
            fields,
            number,
            field(count, number),
            new SignatureInput(conventionRead, form),
        );
        methods.append(link.tree.methods.add(make));
    }
}

// The only supplied value is the selected pointer. An absent subject cannot supply a mutable origin.
function activeView(link: mut<Link>, type: TypeId, number: uint32): Id<Type> {
    const rows = link.names.callables.of(type);
    let index: uint32 = 0;
    while (index < rowCount(rows) && rowAt(rows, index).number !== number) {
        index += 1;
    }
    if (index === rowCount(rows)) {
        throw new Error("Missing subject of a read interface");
    }
    const form = valueType(link, type);
    const name = link.tree.types.at(form).name;
    const from = link.tree.types.at(form).inputs;
    const width = link.names.families.changes.count(type);
    const first = from.count - width;
    let inputs = new IdList<Type>();
    for (let i: uint32 = 0; i < from.count; i += 1) {
        if (i < first || link.names.families.changes.supplies(type, index, i - first)) {
            inputs.append(link.plain(intrinsicAny));
        } else {
            const empty = link.runtime(runtimeEmptyChange);
            inputs.append(link.plain(empty));
        }
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(name, run));
}

export function readView(
    link: mut<Link>,
    type: TypeId,
    number: uint32,
    value: ExpressionId,
    concrete: TypeId,
): ExpressionId {
    const count = link.layout.views.receivers(type);
    const slice = link.program.types.kind(concrete).same(kindSlice);
    const nested = readsLoans(link, concrete) || changesLoans(link, concrete);
    let subject = slice ? value : holding(link, value, heldRead);
    const name = link.struct(type);
    let constructor = reference(link.tree, name);
    if (link.names.families.changes.separate(type)) {
        const form = activeView(link, type, number);
        const make = typeValue(link.tree, form);
        const tag = whichConstructor(link, number);
        return invoke2(link.tree, make, tag, subject);
    }
    let carried: Id<Type> | null = null;
    let read: Id<Type> | null = null;
    if (nested && (count !== 1 || readsLoans(link, concrete))) {
        // One origin stands for the loan of the object and the loans inside it.
        let form = valueType(link, type);
        let closed = receiverType(link, concrete, false);
        const saved = placeType(link.tree, value);
        if (saved !== null && !slice) {
            let places = new IdList<Type>();
            const name = link.plain(saved.owner);
            const field = saved.field;
            const address = field === null ? name : link.plain(new Associated(name, field));
            places.append(address);
            if (ownReads(link, concrete)) {
                const record = link.plain(saved);
                places.append(link.plain(new Associated(record, originRead.name)));
            }
            const run = link.tree.types.run(places);
            read = link.plain(new OriginOfPlaces(run, true));
            form = readFrom(link, form, read, null);
            closed = readFrom(link, closed, read, null);
        }
        const width = link.names.families.changes.count(concrete);
        if (
            saved !== null &&
            width !== 0 &&
            width === link.names.families.changes.count(type) &&
            usesOrigin(link, closed, true) &&
            !link.names.families.applied(concrete)
        ) {
            carried = link.plain(saved);
            form = objectOrigins(link, concrete, form, carried);
            closed = objectOrigins(link, concrete, closed, carried);
        }
        if (width === 0 && usesOrigin(link, form, true)) {
            const empty = link.runtimeType(runtimeEmptyChange);
            form = readFrom(link, form, null, empty);
        }
        constructor = typeValue(link.tree, form);
        subject = rebound(link, intrinsicRebind, closed, subject);
    }
    let fields = new IdList<Expression>();
    if (count !== 1) {
        if (nested) {
            const raw = receiverType(link, concrete, true);
            const slot = read === null ? raw : readFrom(link, raw, read, null);
            const exact = carried === null ? slot : objectOrigins(link, concrete, slot, carried);
            const optional = typeValue(link.tree, exact);
            subject = invoke1(link.tree, optional, subject);
        } else {
            // The first field may be absent. Get the origin from the chosen pointer or span.
            const typeOf = link.tree.addExpression(intrinsicTypeOf);
            const form = invoke1(link.tree, typeOf, subject);
            const origin = member(link.tree, form, "origin");
            constructor = link.tree.addExpression(new Subscript(constructor, origin));
            const optional = link.tree.addExpression(intrinsicOptional);
            subject = invoke1(link.tree, optional, subject);
        }
        fields.append(integer(link.tree, number));
    }
    const rows = link.names.callables.of(type);
    for (let i: uint32 = 0; i < count; i += 1) {
        fields.append(rowAt(rows, i).number === number ? subject : link.tree.addExpression(absent));
    }
    return invoke(link.tree, constructor, fields);
}

export function subject(
    link: mut<Link>,
    input: ExpressionId,
    count: uint32,
    number: uint32,
    concrete: TypeId,
): ExpressionId {
    const slot = member(link.tree, input, field(count, number));
    const view = count === 1 ? slot : shown(link.tree, slot, "value");
    return link.program.types.kind(concrete).same(kindSlice) ? view : load(link.tree, view, true);
}

export function readSubject(link: mut<Link>, count: uint32, number: uint32, concrete: TypeId): ExpressionId {
    const self = link.tree.addExpression(receiver);
    const value = subject(link, self, count, number, concrete);
    return link.layout.loans.cell(concrete) ? holding(link, value, heldRead) : value;
}

// Rebuild the descriptor without changing its supplier or the lifetime of its payload.
export function descriptor(
    link: mut<Link>,
    type: TypeId,
    code: ExpressionId,
    object: ExpressionId | null,
    count: ExpressionId | null,
): ExpressionId {
    const form = valueType(link, type);
    const inputs = link.tree.types.at(form).inputs;
    const infer =
        object !== null &&
        link.program.types.kind(type).same(kindInterface) &&
        inputs.count === 1 &&
        usesOrigin(link, link.tree.types.item(inputs, 0), false) &&
        !changesLoans(link, type);
    const name = link.tree.types.at(form).name;
    const constructor = infer ? link.plain(name) : form;
    const callee = typeValue(link.tree, constructor);
    if (link.program.types.kind(type).same(kindCallable) && !link.layout.functionObject(type)) {
        return invoke1(link.tree, callee, code);
    }
    let payload = object;
    if (payload === null) {
        const binding = link.runtime(runtimeNoobject);
        const empty = reference(link.tree, binding);
        payload = invoke0(link.tree, empty);
    }
    if (!link.layout.views.counts(type)) {
        return invoke2(link.tree, callee, code, payload);
    }
    const length = count ?? integer(link.tree, 0);
    return invoke3(link.tree, callee, code, payload, length);
}

export function valueOf(
    link: mut<Link>,
    type: TypeId,
    number: uint32,
    object: ExpressionId,
    count: ExpressionId | null,
): ExpressionId {
    const code = integer(link.tree, number);
    return descriptor(link, type, code, object, count);
}

// The origins of everything that an arrow captures as a loan.
export class CapturedOrigins implements ImplicitlyCopyable {
    readonly read: Id<Type> | null;
    readonly change: Id<Type> | null;

    constructor(read: Id<Type> | null, change: Id<Type> | null) {
        this.read = read;
        this.change = change;
    }
}

// Compare[origin_of(names)](7, newobject(…))
export function functionObject(
    link: mut<Link>,
    type: TypeId,
    number: uint32,
    object: ExpressionId,
    origins: CapturedOrigins,
): ExpressionId {
    const closed = valueType(link, type);
    const form = readFrom(link, closed, origins.read, origins.change);
    const code = integer(link.tree, number);
    const make = typeValue(link.tree, form);
    return invoke2(link.tree, make, code, object);
}

export function plainFunction(link: mut<Link>, type: TypeId, number: uint32): ExpressionId {
    const code = integer(link.tree, number);
    return descriptor(link, type, code, null, null);
}
