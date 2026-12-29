import { IdList } from "@base/identity/list";
import { type Arithmetic, Bound, through } from "@core/operations/compute";
import type { OperationId } from "@core/operations/operation";
import type { Origin } from "@core/storage/origin";
import { appendRow, rowCount } from "@platform/list";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { kindArray, kindBoolean, kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Block } from "../../tree/block.js";
import { Choice, type Expression } from "../../tree/expression.js";
import { intrinsicBool, intrinsicOptional } from "../../tree/intrinsic.js";
import { operatorEqual, operatorLess, operatorLessEqual, operatorNot } from "../../tree/operator.js";
import { Assign, Evaluate, If, type Statement } from "../../tree/statement.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke0,
    invoke1,
    invoke3,
    load,
    method0,
    named,
    reference,
    truth,
    typeValue,
    unary,
} from "../frame/expression.js";
import { type Frame, heldChange, heldRead, holding } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import type { Source } from "../frame/source.js";
import { valueType } from "../types/typing.js";
import { absence, scalar } from "../../layout/union.js";
import { absent } from "../../tree/literal.js";
import { missingValue } from "../values/arm.js";
import { objectValue } from "../values/constant.js";
import { arithmetic } from "../values/number.js";

// A source node has one number throughout the program, including across modules and queue submissions.
export function devicePlace(link: mut<Link>, origin: Origin, message: string): ExpressionId {
    const site = origin.node.position + 1;
    if (link.gpu.places.insert(site, 0, rowCount(link.gpu.origins)) === null) {
        appendRow(link.gpu.origins, origin);
        appendRow(link.gpu.messages, message);
    }
    return integer(link.tree, site);
}

export function noted(link: mut<Link>, origin: Origin, code: uint32, message: string): ExpressionId {
    const module = link.gpu.provider;
    const binding = link.library(module, "noted");
    const callee = reference(link.tree, binding);
    const number = integer(link.tree, code);
    const site = devicePlace(link, origin, message);
    const at = link.gpu.at();
    return invoke3(link.tree, callee, at, number, site);
}

function block(link: mut<Link>, statement: Statement): Block {
    let statements = new IdList<Statement>();
    statements.append(link.tree.addStatement(statement));
    return link.tree.block(statements);
}

export function deviceBound(
    frame: mut<Frame>,
    source: Source,
    id: OperationId,
    index: ExpressionId,
    length: ExpressionId,
): void {
    const device = frame.link.gpu.device;
    if (device === null) {
        throw new Error("A device bound without a device");
    }
    const bound = source.code.body.row(id).operation;
    if (!is<Bound>(bound)) {
        throw new Error("Expected a device bound");
    }
    const comparison = bound.comparison.same(through) ? operatorLessEqual : operatorLess;
    const valid = binary(frame.link.tree, comparison, index, length);
    const type = frame.link.plain(intrinsicBool);
    const test = frame.keep(valid, type);
    frame.link.gpu.bounds.insert(device, id.position, test.position);
    const invalid = unary(frame.link.tree, operatorNot, test);
    const record = noted(frame.link, source.code.body.row(id).origin, 1, "");
    const failure = block(frame.link, new Evaluate(record, true));
    frame.statement(new If(invalid, failure, null));
}

// Make an initialized Plain value without invoking the program's constructors.
function deviceZero(link: mut<Link>, type: TypeId): ExpressionId {
    const kind = link.program.types.kind(type);
    const form = valueType(link, type);
    const constructor = typeValue(link.tree, form);
    if (scalar(kind)) {
        const value = kind.same(kindBoolean) ? truth(link.tree, false) : integer(link.tree, 0);
        return invoke1(link.tree, constructor, value);
    }
    if (kind.same(kindArray)) {
        const size = link.program.types.size(link.program.types.extent(type));
        if (size === null) {
            throw new Error("A device array without a fixed extent");
        }
        if (size === 0) {
            return invoke0(link.tree, constructor);
        }
        const item = link.program.types.argument(type, 0);
        const zero = deviceZero(link, item);
        const fill = named(link.tree, "fill", zero);
        return invoke1(link.tree, constructor, fill);
    }
    if (absence(link.program, type)) {
        return link.tree.expressions.add(absent);
    }
    if (kind.same(kindUnion)) {
        for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
            if (absence(link.program, link.program.types.member(type, i))) {
                return missingValue(link, type);
            }
        }
        throw new Error("The device union lacks a specified zero");
    }
    const layout = link.program.classLayout(type);
    if (layout !== null && (layout.form.external !== null || layout.form.encoded)) {
        throw new Error("The native device type lacks a specified zero");
    }
    const fields = link.program.fieldsOf(type);
    if (fields === null) {
        throw new Error("A Plain aggregate must have a field layout");
    }
    let parts = new IdList<Expression>();
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const child = link.program.field(link.program.at(fields, i)).type;
        const zero = deviceZero(link, child);
        parts.append(zero);
    }
    return objectValue(link, type, parts);
}

// Only the failing branch fills this home. The choice forms just the selected address.
function scratch(frame: mut<Frame>, type: TypeId, test: ExpressionId): ExpressionId {
    const form = valueType(frame.link, type);
    const space = frame.link.typeOf1(intrinsicOptional, form);
    const home = typeValue(frame.link.tree, space);
    const empty = invoke0(frame.link.tree, home);
    const storage = frame.keep(empty, space);
    const value = deviceZero(frame.link, type);
    const fill = invoke1(frame.link.tree, home, value);
    const invalid = unary(frame.link.tree, operatorNot, test);
    const failure = block(frame.link, new Assign(storage, fill));
    frame.statement(new If(invalid, failure, null));
    return method0(frame.link.tree, storage, "value");
}


// A failed read supplies a value without forming either address.
export function deviceRead(frame: mut<Frame>, type: TypeId, value: ExpressionId, test: ExpressionId): ExpressionId {
    const zero = deviceZero(frame.link, type);
    const selected = frame.link.tree.expressions.add(new Choice(test, value, zero));
    const form = valueType(frame.link, type);
    return frame.keep(selected, form);
}

export function deviceLoan(
    frame: mut<Frame>,
    type: TypeId,
    element: ExpressionId,
    test: ExpressionId,
    change: boolean,
): ExpressionId {
    const empty = scratch(frame, type, test);
    const held = change ? heldChange : heldRead;
    const address = holding(frame.link, element, held);
    const fallback = holding(frame.link, empty, held);
    const pointer = frame.link.tree.expressions.add(new Choice(test, address, fallback));
    return load(frame.link.tree, pointer, change);
}

// Materialize both operands before checking either one. The valid branch cannot raise.
export function division(
    frame: mut<Frame>,
    source: Source,
    op: Arithmetic,
    first: ExpressionId,
    second: ExpressionId,
): ExpressionId {
    const type = source.slot(op.result).type;
    const form = valueType(frame.link, type);
    const left = frame.keep(first, form);
    const right = frame.keep(second, form);
    const zero = integer(frame.link.tree, 0);
    const result = frame.keep(zero, form);
    const origin = source.code.body.row(frame.current).origin;
    const empty = binary(frame.link.tree, operatorEqual, right, zero);
    const record = noted(frame.link, origin, 2, "");
    const failure = block(frame.link, new Evaluate(record, true));
    const value = arithmetic(frame.link, op, left, right, null);
    const valid = block(frame.link, new Assign(result, value));
    frame.statement(new If(empty, failure, valid));
    return result;
}
