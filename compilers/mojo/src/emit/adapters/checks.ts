import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Arithmetic, Bound, through } from "@core/operations/compute";
import type { OperationId } from "@core/operations/operation";
import type { ElementStep } from "@core/storage/place";
import type { Origin } from "@core/storage/origin";
import { appendRow, rowCount } from "@platform/list";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { opDivide } from "@syntax/tokens/operators";
import { kindBoolean, kindChar } from "@types/domains/domains";
import { signedInteger } from "@types/domains/numbers";
import { modeChecked } from "@types/domains/operators";
import type { TypeId } from "@types/rows/type-rows";
import type { Block } from "../../tree/block.js";
import { Choice, type Expression } from "../../tree/expression.js";
import { intrinsicBool } from "../../tree/intrinsic.js";
import {
    operatorAnd,
    operatorEqual,
    operatorLess,
    operatorLessEqual,
    operatorNegate,
    operatorNot,
} from "../../tree/operator.js";
import { Assign, Evaluate, If, type Statement } from "../../tree/statement.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke0,
    invoke1,
    invoke3,
    load,
    member,
    method0,
    method1,
    reference,
    truth,
    typeValue,
    unary,
} from "../frame/expression.js";
import { type Frame, heldChange, heldRead, holding } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import type { Source } from "../frame/source.js";
import { storeType, typeOf1, valueType } from "../types/typing.js";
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

// Storage for a real loan or write. Only the failed path initializes it and uses its address.
function scratch(frame: mut<Frame>, type: TypeId, test: ExpressionId): ExpressionId {
    const form = valueType(frame.link, type);
    const binding = frame.link.library("std.memory", "MaybeUninit");
    const box = typeOf1(frame.link, binding, form);
    const constructor = typeValue(frame.link.tree, box);
    const space = storeType(frame.link, form, false);
    const home = typeValue(frame.link.tree, space);
    const empty = invoke0(frame.link.tree, home);
    const storage = frame.keep(empty, space);
    const zeros = method0(frame.link.tree, constructor, "zeroed");
    // Device scratch holds only plain values with a valid zero representation.
    const value = method0(frame.link.tree, zeros, "unsafe_assume_init");
    const fill = method1(frame.link.tree, storage, "fill", value);
    const invalid = unary(frame.link.tree, operatorNot, test);
    const failure = block(frame.link, new Evaluate(fill, true));
    frame.statement(new If(invalid, failure, null));
    return method0(frame.link.tree, storage, "at");
}

export function deviceElement(
    frame: mut<Frame>,
    step: ElementStep,
    element: ExpressionId,
    change: boolean,
): ExpressionId {
    const device = frame.link.gpu.device;
    if (device === null || step.bound === null) {
        return element;
    }
    const saved = frame.link.gpu.bounds.lookup(device, step.bound);
    if (saved === null) {
        return element;
    }
    const test = new Id<Expression>(saved);
    const kind = frame.link.program.types.kind(step.type);
    // A scalar read is its own loan. Do not take either address, even transiently.
    if (!change && (kind.numeric() || kind.same(kindChar) || kind.same(kindBoolean))) {
        const form = valueType(frame.link, step.type);
        const constructor = typeValue(frame.link.tree, form);
        const zero = kind.same(kindBoolean) ? truth(frame.link.tree, false) : integer(frame.link.tree, 0);
        const empty = invoke1(frame.link.tree, constructor, zero);
        const value = frame.link.tree.expressions.add(new Choice(test, element, empty));
        return frame.keep(value, form);
    }
    const empty = scratch(frame, step.type, test);
    const held = change ? heldChange : heldRead;
    const address = holding(frame.link, element, held);
    const fallback = holding(frame.link, empty, held);
    const pointer = frame.link.tree.expressions.add(new Choice(test, address, fallback));
    return load(frame.link.tree, pointer, change);
}

function overflow(
    link: mut<Link>,
    op: Arithmetic,
    left: ExpressionId,
    right: ExpressionId,
    type: TypeId,
): ExpressionId | null {
    if (!op.policy.same(modeChecked) || !op.operator.same(opDivide) || !signedInteger(op.domain)) {
        return null;
    }
    const form = valueType(link, type);
    const name = typeValue(link.tree, form);
    const minimum = member(link.tree, name, "min");
    const first = binary(link.tree, operatorEqual, left, minimum);
    const one = integer(link.tree, 1);
    const minus = unary(link.tree, operatorNegate, one);
    const second = binary(link.tree, operatorEqual, right, minus);
    return binary(link.tree, operatorAnd, first, second);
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
    let valid = block(frame.link, new Assign(result, value));
    const invalid = overflow(frame.link, op, left, right, type);
    if (invalid !== null) {
        const error = noted(frame.link, origin, 5, "");
        const large = block(frame.link, new Evaluate(error, true));
        valid = block(frame.link, new If(invalid, large, valid));
    }
    frame.statement(new If(empty, failure, valid));
    return result;
}
