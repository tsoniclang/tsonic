import { runtimeNoobject } from "../../runtime/catalog.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { DeliveryKey } from "@core/storage/key";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { kindCallable, kindSlice } from "@types/domains/domains";
import { readPassing, type TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../../platform/format.js";
import { type Expression, receiver, Subscript } from "../../tree/expression.js";
import { intrinsicOptional, intrinsicPointer, intrinsicTypeOf, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { StructField } from "../../tree/item.js";
import { absent } from "../../tree/literal.js";
import {
    type ExpressionId,
    integer,
    invoke,
    invoke0,
    invoke1,
    invoke2,
    invoke3,
    typeValue,
    load,
    member,
    method0,
    named,
    reference,
} from "../frame/expression.js";
import { heldRead, holding } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { contentType, pointerTo, valueType } from "./typing.js";

// Lowering §29.1. A closed local read carries its actual receiver, with the origin of the view.

function field(count: uint32, ordinal: uint32): string {
    return count === 1 ? "subject" : concat("subject_", decimal(ordinal));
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
        const slice = link.program.types.kind(concrete).same(kindSlice);
        const item = slice ? contentType(link, concrete, readPassing) : valueType(link, concrete);
        const view = slice ? item : pointerTo(link, item, false);
        const form = count === 1 ? view : link.typeOf1(intrinsicOptional, view);
        fields.append(link.tree.fields.add(new StructField(field(count, row.number), form)));
    }
    link.inside = false;
}

export function readView(
    link: mut<Link>,
    type: TypeId,
    number: uint32,
    value: ExpressionId,
    slice: boolean,
): ExpressionId {
    const count = link.names.callables.receivers(type);
    let subject = value;
    if (!slice) {
        const pointer = link.tree.addExpression(intrinsicPointer);
        const place = named(link.tree, "to", value);
        subject = invoke1(link.tree, pointer, place);
    }
    const name = link.struct(type);
    let constructor = reference(link.tree, name);
    let fields = new IdList<Expression>();
    if (count !== 1) {
        // The first field may be absent. Get the origin from the actual pointer or span at compile time.
        const typeOf = link.tree.addExpression(intrinsicTypeOf);
        const form = invoke1(link.tree, typeOf, subject);
        const origin = member(link.tree, form, "origin");
        constructor = link.tree.addExpression(new Subscript(constructor, origin));
        const optional = link.tree.addExpression(intrinsicOptional);
        subject = invoke1(link.tree, optional, subject);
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
    const view = count === 1 ? slot : method0(link.tree, slot, "value");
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
    const callee = typeValue(link.tree, form);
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

export function plainFunction(link: mut<Link>, type: TypeId, number: uint32): ExpressionId {
    const code = integer(link.tree, number);
    return descriptor(link, type, code, null, null);
}
