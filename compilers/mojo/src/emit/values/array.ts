import { intrinsicList } from "../../tree/intrinsic.js";
import { placeType } from "../frame/expression.js";
import { runtimeEmptyChange } from "../../runtime/catalog.js";
import { Id } from "@base/identity/id";
import type { InstanceKey } from "@core/storage/key";
import { is } from "@platform/core";
import type { BindingRef, ExpressionRef } from "@core/bodies/structure";
import { declaredType, readFrom, usesOrigin } from "../types/typing.js";
import { list, typeValue, invoke0, type ExpressionId } from "../frame/expression.js";
import { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import { kindArray } from "@types/domains/domains";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

function emptyArray(program: Program, type: TypeId): boolean {
    if (!program.types.kind(type).same(kindArray)) {
        return false;
    }
    const size = program.types.size(program.types.extent(type));
    return size !== null && size === 0;
}

// The open type of a value in construction. Only a generic body has one.
export function constructedType(frame: Frame, id: ExpressionRef, receiver: BindingRef): TypeId | null {
    const caller = frame.body.id;
    return frame.link.variables !== null && is<Id<InstanceKey>>(caller)
        ? (frame.link.names.families.source.expression(caller, id) ??
              frame.link.names.families.source.binding(caller, receiver))
        : frame.body.binding(receiver).declared;
}

export function constructed(frame: mut<Frame>, id: ExpressionRef, receiver: BindingRef): ExpressionId {
    const declared = constructedType(frame, id, receiver);
    const type = frame.body.expression(id).type;
    return filled(frame, type, declared);
}

export function emptyList(frame: mut<Frame>, id: ExpressionRef, receiver: BindingRef): ExpressionId {
    const source = constructedType(frame, id, receiver);
    const type = frame.body.expression(id).type;
    const form = declaredType(frame.link, source, type);
    let exact = form;
    if (usesOrigin(frame.link, form, true)) {
        const name = frame.link.runtime(runtimeEmptyChange);
        const empty = frame.link.plain(name);
        exact = readFrom(frame.link, form, null, empty);
    }
    const callee = typeValue(frame.link.tree, exact);
    return invoke0(frame.link.tree, callee);
}

export function filled(frame: mut<Frame>, type: TypeId, source: TypeId | null): ExpressionId {
    // Without elements no zero value of the element type is needed.
    if (emptyArray(frame.link.program, type)) {
        const nothing = new IdList<Expression>();
        return list(frame.link.tree, nothing);
    }
    const form = declaredType(frame.link, source, type);
    const callee = typeValue(frame.link.tree, form);
    return invoke0(frame.link.tree, callee);
}

// The leading operands have already been saved. Read the type before the move.
export function listStorage(
    frame: mut<Frame>,
    id: ExpressionRef,
    receiver: BindingRef,
    items: IdList<Expression>,
): ExpressionId {
    const source = constructedType(frame, id, receiver);
    const type = frame.body.expression(id).type;
    const form = declaredType(frame.link, source, type);
    if (items.count() === 1 && usesOrigin(frame.link, form, true)) {
        const place = placeType(frame.link.tree, items.at(0));
        if (place !== null) {
            const item = frame.link.plain(place);
            const exact = frame.link.typeOf1(intrinsicList, item);
            const typed = typeValue(frame.link.tree, exact);
            return invoke0(frame.link.tree, typed);
        }
    }
    const callee = typeValue(frame.link.tree, form);
    return invoke0(frame.link.tree, callee);
}
