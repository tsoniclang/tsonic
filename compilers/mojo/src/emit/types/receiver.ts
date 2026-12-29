// Lowering §29.1. A closed local read carries its actual receiver, with the origin of the view.
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { DeliveryKey } from "@core/storage/key";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { kindSlice } from "@types/domains/domains";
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
    invoke1,
    load,
    member,
    method0,
    named,
    reference,
} from "../frame/expression.js";
import { heldRead, holding } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { contentType, pointerTo, typeOf1, valueType } from "./typing.js";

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
        const form = count === 1 ? view : typeOf1(link, intrinsicOptional, view);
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
        const pointer = link.tree.expressions.add(intrinsicPointer);
        const place = named(link.tree, "to", value);
        subject = invoke1(link.tree, pointer, place);
    }
    const name = link.struct(type);
    let constructor = reference(link.tree, name);
    let fields = new IdList<Expression>();
    if (count !== 1) {
        // The first field may be absent. Get the origin from the actual pointer or span at compile time.
        const typeOf = link.tree.expressions.add(intrinsicTypeOf);
        const form = invoke1(link.tree, typeOf, subject);
        const origin = member(link.tree, form, "origin");
        constructor = link.tree.expressions.add(new Subscript(constructor, origin));
        const optional = link.tree.expressions.add(intrinsicOptional);
        subject = invoke1(link.tree, optional, subject);
        fields.append(integer(link.tree, number));
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        fields.append(i === number ? subject : link.tree.expressions.add(absent));
    }
    return invoke(link.tree, constructor, fields);
}

export function readSubject(link: mut<Link>, count: uint32, number: uint32, concrete: TypeId): ExpressionId {
    const self = link.tree.expressions.add(receiver);
    const slot = member(link.tree, self, field(count, number));
    const view = count === 1 ? slot : method0(link.tree, slot, "value");
    if (link.program.types.kind(concrete).same(kindSlice)) {
        return view;
    }
    const value = load(link.tree, view, true);
    return link.layout.loans.cell(concrete) ? holding(link, value, heldRead) : value;
}
