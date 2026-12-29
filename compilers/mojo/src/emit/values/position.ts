// §36.3. A saved position contains a route number and the indices seen
// by its producer. Caller and producer always use the same encoding.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { OperationId } from "@core/operations/operation";
import type { mut, uint32 } from "@platform/core";
import type { Paths } from "../../selection/paths.js";
import { Choice, type Expression, Subscript } from "../../tree/expression.js";
import { intrinsicArray, intrinsicUInt32, intrinsicUInt64 } from "../../tree/intrinsic.js";
import {
    operatorBitAnd,
    operatorBitOr,
    operatorEqual,
    operatorShiftLeft,
    operatorShiftRight,
} from "../../tree/operator.js";
import { CountName, type Type } from "../../tree/type.js";
import { binary, type ExpressionId, integer, invoke1, list } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { typeOf2 } from "../types/typing.js";

export function positionType(link: mut<Link>, paths: Paths): Id<Type> {
    if (paths.wide()) {
        return link.plain(intrinsicUInt64);
    }
    const word = link.plain(intrinsicUInt32);
    if (paths.depth < 2) {
        return word;
    }
    const width = link.plain(new CountName(paths.depth + 1));
    return typeOf2(link, intrinsicArray, word, width);
}

function component(link: mut<Link>, saved: ExpressionId, position: uint32): ExpressionId {
    const at = integer(link.tree, position);
    return link.tree.expressions.add(new Subscript(saved, at));
}

function word(link: mut<Link>, value: ExpressionId): ExpressionId {
    const width = link.tree.expressions.add(intrinsicUInt32);
    return invoke1(link.tree, width, value);
}

export function positionTag(link: mut<Link>, paths: Paths, saved: ExpressionId): ExpressionId {
    if (paths.depth > 1) {
        return component(link, saved, 0);
    }
    if (!paths.wide()) {
        return saved;
    }
    const bits = integer(link.tree, 32);
    const tag = binary(link.tree, operatorShiftRight, saved, bits);
    return word(link, tag);
}

export function positionIndex(link: mut<Link>, paths: Paths, saved: ExpressionId, at: uint32): ExpressionId {
    if (paths.depth > 1) {
        return component(link, saved, at + 1);
    }
    if (!paths.wide()) {
        return saved;
    }
    const mask = integer(link.tree, 0xffff_ffff);
    const key = binary(link.tree, operatorBitAnd, saved, mask);
    return word(link, key);
}

export function encodePosition(
    link: mut<Link>,
    paths: Paths,
    tag: ExpressionId,
    keys: IdList<Expression>,
): ExpressionId {
    if (paths.depth === 0) {
        return tag;
    }
    if (paths.depth > 1) {
        let parts = new IdList<Expression>();
        parts.append(tag);
        for (let i: uint32 = 0; i < paths.depth; i += 1) {
            if (i < keys.count()) {
                parts.append(keys.at(i));
            } else {
                parts.append(integer(link.tree, 0));
            }
        }
        return list(link.tree, parts);
    }
    const index = keys.count() === 0 ? integer(link.tree, 0) : keys.at(0);
    if (!paths.wide()) {
        return index;
    }
    const width = link.tree.expressions.add(intrinsicUInt64);
    const high = invoke1(link.tree, width, tag);
    const bits = integer(link.tree, 32);
    const shifted = binary(link.tree, operatorShiftLeft, high, bits);
    const low = invoke1(link.tree, width, index);
    return binary(link.tree, operatorBitOr, shifted, low);
}

// The callee was evaluated once. Reuse its value unchanged when the
// numbering agrees, otherwise translate just the discriminant.
export function forwardPosition(
    link: mut<Link>,
    body: uint32,
    exit: OperationId,
    producer: uint32,
    saved: ExpressionId,
): ExpressionId {
    const outer = link.names.elements.positions.returns.paths(body);
    const inner = link.names.elements.positions.returns.paths(producer);
    let same = outer.depth === inner.depth && outer.count === inner.count;
    for (let i: uint32 = 0; same && i < inner.count; i += 1) {
        if (link.names.elements.positions.returns.tag(body, exit, i) !== i) {
            same = false;
        }
    }
    if (same) {
        return saved;
    }
    const key = positionTag(link, inner, saved);
    const last = link.names.elements.positions.returns.tag(body, exit, inner.count - 1);
    let tag = integer(link.tree, last);
    for (let i = inner.count - 1; i > 0; i -= 1) {
        const from = integer(link.tree, i - 1);
        const yes = binary(link.tree, operatorEqual, key, from);
        const to = link.names.elements.positions.returns.tag(body, exit, i - 1);
        const number = integer(link.tree, to);
        tag = link.tree.expressions.add(new Choice(yes, number, tag));
    }
    let keys = new IdList<Expression>();
    for (let i: uint32 = 0; i < inner.depth; i += 1) {
        keys.append(positionIndex(link, inner, saved, i));
    }
    return encodePosition(link, outer, tag, keys);
}
