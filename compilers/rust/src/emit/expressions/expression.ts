import type { Arm } from "@core/bodies/statements";
import { handled, testEdges, nativeReplacement, written } from "../frame/events.js";
import {
    nativeSignal,
    writtenSignal,
    signalCompleted,
    signalFailed,
    signalReplacement,
} from "@program/targets/control/bodies";
import { absence, nullable } from "../../layout/union.js";
import { pointer } from "../../layout/loan.js";
import { optionalPayload } from "@program/types/type-contents";
import { readPassing } from "@types/rows/type-rows";
import { opShiftRightUnsigned } from "@syntax/tokens/operators";
import { logicalRight } from "../values/number.js";
import { continues, proceed } from "../statements/exits.js";
import { relationEqual } from "@types/domains/operators";
import { Absurd, Excluded, Method, Instruction } from "../../tree/expression.js";
import { Host } from "@program/targets/control/bodies";
import type { Departure } from "@program/targets/control/events";
import { callerLoan, type Source } from "../frame/source.js";
import type { borrow } from "@platform/core";
import { kindVoid, kindNever, floating, numeric } from "@types/domains/domains";
import type { ExpressionKind } from "@core/bodies/expressions";
import type { Element as SharedElement } from "@core/bodies/expressions";
import type { Facts } from "@program/targets/selection/facts";
import type { Outcome } from "@program/targets/control/events";
import { ReserveList, PushItem } from "../../tree/statement.js";
import { Variable, Optional, Tuple } from "../../tree/expression.js";
import { convertUnion, deliverUnion, readMember, storedView, test, widen } from "../values/union.js";
import { view } from "../values/view.js";
import { zeroArray } from "../values/array.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, is, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { type ClosureKey } from "@core/storage/key";
import { CallableConstant } from "@core/storage/constant";
import { BindingRef } from "@core/bodies/structure";
import {
    Field as Member,
    SharedField,
    ThroughLoan,
    ArmValue,
    Initializer as FieldInput,
    AppendRange,
} from "@core/bodies/expressions";
import { Path, Raise, Lend, Immediate, CopyValue, Impossible } from "@program/targets/control/events";
import { Task, SequenceBody, AsyncSequence, ConstructorBody } from "@program/targets/control/bodies";
import { kindArray, kindList, kindUnion } from "@types/domains/domains";
import {
    Builtin,
    Binary,
    Negated,
    Truth,
    IfValue,
    Cloned,
    TailValue,
    Field,
    Global,
    Address,
    Element,
    Load,
    Matches,
    type Expression,
    FunctionValue as Arrow,
    Captured,
    Initializer,
    ObjectValue,
    Template,
    TemplatePart,
    Launch,
    Fallible,
    Vector,
} from "../../tree/expression.js";
import { Evaluate, Hold } from "../../tree/statement.js";
import { Arity } from "../../tree/type.js";
import { localField, identity } from "../../layout/class.js";
import { fieldPath } from "../../layout/packed.js";
import { environmentName } from "../../layout/environment.js";
import { closureName, arrowPath } from "../../selection/names.js";
import { concat } from "../../platform/format.js";
import { captureSlot } from "../types/environment.js";
import { Forms, valueType } from "../types/typing.js";
import { plain, invocationEffect } from "../adapters/plain.js";
import { entryBlock, RangeCall } from "../cleanup/entries.js";
import { Growth } from "../../tree/instruction.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { placeText } from "../frame/link.js";
import { depart, directFinish, splitSignal } from "../statements/exits.js";
import { ArmSource, common, selectArm, pack } from "../values/arm.js";
import { tag } from "../values/union.js";
import { constant, zeros } from "../values/constant.js";
import { convert, relation, single, checked, arithmetic } from "../values/number.js";
import { bound } from "../values/text.js";
import { bound as checkBound } from "../operations/list.js";
import { awaitValue } from "../suspension/resume.js";
import { rawCall, taskBody } from "./calls.js";
import { installField, installGroup, appendRange, receiverField, completeReceiver } from "./construction.js";
import {
    save,
    readAddress,
    observe,
    ownerValue,
    projectionPlace,
    borrowPlace,
    coercedItem,
    bindValue,
} from "./places.js";

import {
    Literal,
    Read,
    Projection,
    TypeTest,
    Cast,
    Scalar,
    Negate,
    Compare,
    Prefix,
    Conditional,
    ShortCircuit,
    Coalesce,
    Construct,
    Fill,
    Interpolate,
    FunctionValue,
    Call,
    Start,
    Wait,
} from "@core/bodies/expressions";
import { type ExpressionRef, Point, sameNode, samePoint } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { Invocation, Storage } from "@program/targets/control/bodies";
import type { Suspension, Use } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";

export function operand(frame: mut<Frame>, page: Source, use: Use): ExpressionId {
    const value = writeUse(frame, page, use, null);
    if (value === null) {
        throw new Error("Selected operand has no Rust value");
    }
    return value;
}
export function writeUse(frame: mut<Frame>, page: Source, use: Use, owner: Point | null): ExpressionId | null {
    const child = writeExpression(frame, page, use);
    return finishUse(frame, page, use, child, owner);
}

function finishUse(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    child: ExpressionId | null,
    owner: Point | null,
): ExpressionId | null {
    const source = page.body.expression(use.expression);
    if (
        child === null ||
        !source.reachable ||
        !eventAt(page.body, use.observe).reachable ||
        page.program.types.kind(source.type).same(kindNever)
    ) {
        return child;
    }
    const value = observe(frame, page, use, child);
    const temporary = use.save;
    const conversion = use.convert;
    const separate =
        (owner === null || !samePoint(owner, use.handoff)) &&
        !samePoint(use.observe, use.handoff) &&
        (conversion === null || !samePoint(conversion, use.handoff));
    // A deferred loan selects its place here. Its saved selectors have
    // already run. Acquiring the address waits until the call handoff.
    if (
        temporary !== null &&
        is<Lend>(use.access) &&
        !is<Immediate>(use.activation) &&
        projectionPlace(page, use) !== null
    ) {
        const home = frame.name(temporary);
        frame.tree.substitute(home, value);
        if (conversion !== null) {
            proceed(frame, page, conversion);
        }
        if (separate) {
            proceed(frame, page, use.handoff);
        }
        return value;
    }
    let actual = value;
    if (temporary !== null) {
        const binding = page.body.binding(temporary);
        if (!binding.mode.mutable() && page.program.types.kind(binding.type).same(kindUnion)) {
            const loan = storedView(page, use);
            const read = binding.mode.read();
            if (!source.type.same(binding.type) || loan !== read) {
                const input = new ArmSource(source.type, value, loan, false);
                actual = convertUnion(frame, page, input, binding.type, read);
            }
        } else if (absence(page.program, source.type) && is<Call<Use, Invocation>>(source.kind)) {
            // A null-valued call returns Option<Infallible>. Keep its effects at
            // observation and let the consumer supply the native type of None.
            frame.statement(new Evaluate(value));
            actual = frame.expression(new Optional(null));
        }
    }
    let delivered = actual;
    if (temporary !== null) {
        const saved = page.body.binding(temporary);
        const saveOwner =
            is<Lend>(use.access) &&
            is<Immediate>(use.activation) &&
            saved.mode.owned() &&
            saved.storage.conditional &&
            pointer(page.program, saved.type, use.mode, page.layout);
        if (saveOwner) {
            frame.saveOwner(page, temporary, actual);
            delivered = ownerValue(frame, temporary, false, use.mode.mutable());
        } else if (stableScalar(page, use, temporary)) {
            const name = frame.name(temporary);
            frame.tree.substitute(name, actual);
        } else {
            delivered = save(frame, page, temporary, actual);
        }
    }
    if (conversion !== null) {
        if (temporary === null) {
            delivered = afterValue(frame, page, delivered, conversion);
        } else {
            proceed(frame, page, conversion);
        }
    }
    if (temporary !== null && is<Lend>(use.access) && is<Immediate>(use.activation)) {
        const home = page.body.binding(temporary);
        if (home.mode.owned() && pointer(page.program, home.type, use.mode, page.layout)) {
            if (use.mode.mutable()) {
                const name = frame.name(temporary);
                frame.tree.markWrite(name);
            }
            delivered = borrowPlace(frame, page, use, delivered, true);
        }
    }
    if (separate) {
        if (temporary === null) {
            return afterValue(frame, page, delivered, use.handoff);
        }
        proceed(frame, page, use.handoff);
    }
    return delivered;
}

function stableScalar(page: Source, use: Use, temporary: BindingRef): boolean {
    const saved = page.body.binding(temporary);
    const row = page.body.expression(use.expression);
    const storage: borrow<Storage> = saved.storage;
    if (
        use.convert !== null ||
        !is<CopyValue>(use.access) ||
        !saved.type.same(row.type) ||
        saved.mutable ||
        saved.mode.mutable() ||
        storage.addressRequired ||
        storage.captured ||
        storage.conditional ||
        storage.suspended ||
        storage.escapes ||
        storage.requiresBacking
    ) {
        return false;
    }
    if (!page.program.types.kind(row.type).numeric()) {
        return false;
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
    if (is<Literal>(kind)) {
        return true;
    }
    if (!is<Read>(kind) || !is<BindingRef>(kind.root)) {
        return false;
    }
    const source = page.body.binding(kind.root);
    return (
        !source.mutable &&
        !source.mode.mutable() &&
        !source.storage.addressRequired &&
        !source.storage.captured &&
        !source.storage.replacesInput &&
        source.type.same(saved.type)
    );
}

export function writeExpression(frame: mut<Frame>, page: Source, use: Use): ExpressionId | null {
    const id = use.expression;
    if (!page.body.expression(id).reachable) {
        return frame.expression(new Excluded());
    }
    return dispatch(frame, page, use);
}

function dispatch(frame: mut<Frame>, page: Source, use: Use): ExpressionId | null {
    const id = use.expression;
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(id).kind;
    if (is<Literal>(node)) {
        const literal = writeLiteral(frame, page, id, node);
        return literal === null ? null : afterValue(frame, page, literal, node.install);
    }
    if (is<Read>(node)) {
        const result = writeRead(frame, page, id, node);
        const at = node.acquire;
        if (at !== null) {
            proceed(frame, page, at);
        }
        return result;
    }
    if (is<Projection<Use>>(node)) {
        const result = writeProjection(frame, page, id, node);
        const at = node.acquire;
        if (at !== null) {
            proceed(frame, page, at);
        }
        return result;
    }
    if (is<TypeTest<Use>>(node)) {
        return writeTypeTest(frame, page, id, node);
    }
    if (is<Cast<Use>>(node)) {
        return writeCast(frame, page, use, node);
    }
    if (is<Scalar<Use>>(node)) {
        return writeScalar(frame, page, id, node);
    }
    if (is<Negate<Use>>(node)) {
        return writeNegate(frame, page, id, node);
    }
    if (is<Compare<Use>>(node)) {
        return writeCompare(frame, page, id, node);
    }
    if (is<Prefix<Use>>(node)) {
        return writePrefix(frame, page, id, node);
    }
    if (is<Conditional<Use>>(node)) {
        return writeConditional(frame, page, id, node);
    }
    if (is<ShortCircuit<Use>>(node)) {
        return writeShortCircuit(frame, page, id, node);
    }
    if (is<Coalesce<Use>>(node)) {
        return writeCoalesce(frame, page, use, node);
    }
    if (is<Construct<Use>>(node)) {
        return writeConstruct(frame, page, id, node);
    }
    if (is<Fill>(node)) {
        return writeFill(frame, page, id, node);
    }
    if (is<Interpolate<Use>>(node)) {
        return writeInterpolate(frame, page, id, node);
    }
    if (is<FunctionValue<Use>>(node)) {
        const callable = writeFunctionValue(frame, page, id, node);
        return callable === null ? null : afterValue(frame, page, callable, node.complete);
    }
    if (is<Call<Use, Invocation>>(node)) {
        return writeCall(frame, page, use, node, false);
    }
    if (is<Start<Use>>(node)) {
        return writeStart(frame, page, id, node);
    }
    return writeWait(frame, page, id, node);
}

function writeLiteral(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Literal): ExpressionId | null {
    return constant(frame.tree, new Forms(page.program, page.layout), node.constant);
}

function writeRead(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Read): ExpressionId | null {
    const root = node.root;
    if (is<BindingRef>(root)) {
        const home = ownerValue(frame, root, false, false);
        if (!rowAt(frame.storage, root.position).vacant) {
            return readMember(frame, page, page.body.expression(id).type, root, home);
        }
        const contents = frame.expression(new Method(home, "as_mut"));
        return frame.expression(new Method(contents, "unwrap"));
    }
    return frame.expression(new Global(root.position, false, page.layout.lazyConstants.at(root.position) !== 0));
}

function writeProjection(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: Projection<Use>,
): ExpressionId | null {
    const value = operand(frame, page, node.base);
    const type = page.body.expression(node.base.expression).type;
    const part: borrow<Member | SharedField | ArmValue | SharedElement<Use> | ThroughLoan> = node.part;
    const forms = new Forms(page.program, page.layout);
    if (is<Member>(part)) {
        const form = page.body.form;
        const base: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(
            node.base.expression,
        ).kind;
        if (is<ConstructorBody>(form) && is<Read>(base)) {
            const root = base.root;
            if (is<BindingRef>(root) && root.position === form.receiver.position) {
                return receiverField(frame, page, root, part.position, false);
            }
        }
        const name = fieldPath(page.program, page.layout.fields, type, part.position);
        return frame.expression(new Field(value, name));
    }
    if (is<ThroughLoan>(part)) {
        return pointer(page.program, type, node.base.mode, page.layout) || frame.tree.isReference(value)
            ? frame.expression(new Load(value, true))
            : value;
    }
    const loan = storedView(page, node.base);
    const owner = new ArmSource(type, value, loan, node.base.mode.mutable());
    if (is<ArmValue>(part)) {
        return selectArm(frame.tree, forms, owner, part.type);
    }
    if (is<SharedField>(part)) {
        return common(frame.tree, forms, owner, part);
    }
    const index = operand(frame, page, part.selector);
    const fixed = page.program.types.kind(type).same(kindArray);
    const event = eventAt(page.body, part.bounds);
    checkBound(frame, page, event, value);
    proceed(frame, page, part.bounds);
    return frame.expression(new Element(value, index, node.base.mode.mutable(), null, fixed));
}

function writeTypeTest(frame: mut<Frame>, page: Source, id: ExpressionRef, node: TypeTest<Use>): ExpressionId | null {
    const value = operand(frame, page, node.value);
    return test(frame, page, node, value);
}

function writeCast(frame: mut<Frame>, page: Source, use: Use, node: Cast<Use>): ExpressionId | null {
    const id = use.expression;
    const value = operand(frame, page, node.value);
    const expression = page.body.expression(id);
    const numeric = node.numeric;
    if (numeric !== null) {
        const place = placeText(page.program, expression.site);
        const at = node.value.handoff;
        const event = eventAt(page.body, at);
        const checked = event.reachable && event.check !== null;
        const result = convert(frame.tree, numeric, value, place, checked);
        return result === null ? null : checkedValue(frame, page, at, result, false);
    }
    if (node.delivery !== null) {
        return view(frame, page, node, value);
    }
    return widen(frame, page, node, value, use);
}

function writeScalar(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Scalar<Use>): ExpressionId | null {
    const left = operand(frame, page, node.left);
    const input: borrow<Use | null> = node.right;
    if (input === null) {
        return single(frame.tree, node.operation, left);
    }
    const right = operand(frame, page, input);
    const computation = eventAt(page.body, node.compute);
    if (computation.reachable && computation.check !== null) {
        const site = placeText(page.program, page.body.expression(id).site);
        const result = checked(frame.tree, node.operation, left, right, site);
        if (result !== null) {
            return checkedValue(frame, page, node.compute, result, false);
        }
    }
    if (node.operation.operator.same(opShiftRightUnsigned)) {
        return logicalRight(frame.tree, node.operation, left, right);
    }
    const op = arithmetic(node.operation);
    return op === null ? null : frame.expression(new Binary(left, op, right));
}

function writeNegate(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Negate<Use>): ExpressionId | null {
    const value = operand(frame, page, node.value);
    return frame.expression(new Negated(value));
}

function comparisonOperand(frame: mut<Frame>, page: Source, use: Use): ExpressionId {
    const saved = use.save;
    const source = page.body.expression(use.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.kind;
    const global = is<Read>(kind) && !is<BindingRef>(kind.root);
    if ((saved !== null && !global) || use.convert !== null || !is<CopyValue>(use.access)) {
        const native = operand(frame, page, use);
        return frame.tree.isReference(native) ? frame.tree.dereference(native) : native;
    }
    const value = writeExpression(frame, page, use);
    if (value === null) {
        throw new Error("Missing Rust comparison operand");
    }
    proceed(frame, page, use.observe);
    let place = readAddress(frame, page, use, value) ? frame.tree.dereference(value) : value;
    if (saved !== null) {
        // A module item is stable across the other operand. Store its address
        // rather than attempting to move a non-Copy value out of a static.
        const loan = frame.expression(new Address(place, false, true));
        const staged = save(frame, page, saved, loan);
        place = frame.tree.dereference(staged);
    }
    if (!samePoint(use.observe, use.handoff)) {
        proceed(frame, page, use.handoff);
    }
    return place;
}

function writeCompare(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Compare<Use>): ExpressionId | null {
    if (identity(page.program, page.body.expression(node.left.expression).type)) {
        let args = new IdList<Expression>();
        args.append(operand(frame, page, node.left));
        args.append(operand(frame, page, node.right));
        const inputs = frame.tree.expressions.run(args);
        const equal = frame.expression(new Builtin("core::ptr::eq", inputs, false));
        return node.relation.same(relationEqual) ? equal : frame.expression(new Negated(equal));
    }
    const left = comparisonOperand(frame, page, node.left);
    const right = comparisonOperand(frame, page, node.right);
    return frame.expression(new Binary(left, relation(node.relation), right));
}

function writePrefix(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Prefix<Use>): ExpressionId | null {
    for (let i: uint32 = 0; i < rowCount(node.effects); i += 1) {
        const value = writeUse(frame, page, rowAt(node.effects, i), null);
        if (value !== null) {
            frame.statement(new Evaluate(value));
        }
    }
    return writeUse(frame, page, node.result, null);
}

export function writeKeys(frame: mut<Frame>, page: Source, item: Arm<Use>, index: uint32): ExpressionId {
    if (index === rowCount(item.keys)) {
        return frame.expression(new Truth(false));
    }
    frame.begin();
    const key = rowAt(item.keys, index);
    const compare = operand(frame, page, key);
    const at = key.decision;
    testEdges(frame, page, at);
    let test = compare;
    if (index + 1 < rowCount(item.keys)) {
        const hit = frame.expression(new Truth(true));
        const remaining = writeKeys(frame, page, item, index + 1);
        test = frame.expression(new IfValue(compare, hit, remaining));
    }
    if (item.decision !== null) {
        test = afterValue(frame, page, test, at);
    }
    const prefix = frame.end();
    return prefix.count === 0 ? test : frame.expression(new TailValue(prefix, test));
}

function writeConditional(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: Conditional<Use>,
): ExpressionId | null {
    const condition = operand(frame, page, node.test);
    const at = node.test.decision;
    const test = frame.crossValue(at, condition, false);
    testEdges(frame, page, at);
    frame.openChoice();
    const yes = arm(frame, page, node.yes, node.installs.yes, id);
    const no = arm(frame, page, node.no, node.installs.no, id);
    frame.closeChoice();
    const result = frame.expression(new IfValue(test, yes, no));
    return afterValue(frame, page, result, at);
}

function writeShortCircuit(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: ShortCircuit<Use>,
): ExpressionId | null {
    const condition = operand(frame, page, node.left);
    const at = node.left.decision;
    const test = frame.crossValue(at, condition, false);
    testEdges(frame, page, at);
    frame.openChoice();
    const yes = node.decisive
        ? decisiveArm(frame, page, true, node.installs.yes)
        : arm(frame, page, node.right, node.installs.yes, id);
    const no = node.decisive
        ? arm(frame, page, node.right, node.installs.no, id)
        : decisiveArm(frame, page, false, node.installs.no);
    frame.closeChoice();
    const result = frame.expression(new IfValue(test, yes, no));
    return afterValue(frame, page, result, at);
}

function writeCoalesce(frame: mut<Frame>, page: Source, consumer: Use, node: Coalesce<Use>): ExpressionId | null {
    const id = consumer.expression;
    const source = page.body.expression(node.left.expression).type;
    const inner = optionalPayload(page.program, source);
    const left = operand(frame, page, node.left);
    const copy =
        inner !== null &&
        consumer.mode.owned() &&
        storedView(page, node.left) &&
        page.program.implicit(inner) &&
        pointer(page.program, inner, readPassing, page.layout);
    const acquire = node.acquire;
    const saved = node.left.save;
    let test = copy ? frame.expression(new Method(left, "cloned")) : left;
    if (
        !copy &&
        inner !== null &&
        consumer.mode.owned() &&
        is<Lend>(node.left.access) &&
        saved === null &&
        !storedView(page, node.left) &&
        page.program.implicit(inner) &&
        !page.layout.bitwise(inner)
    ) {
        test = frame.expression(new Cloned(left));
    }
    if (
        acquire !== null &&
        saved !== null &&
        page.body.binding(saved).storage.conditional &&
        page.body.binding(saved).mode.owned() &&
        nullable(page.program, source)
    ) {
        const name = frame.name(saved);
        frame.tree.markWrite(name);
        test = frame.expression(new Method(left, "take"));
    }
    const at = node.left.decision;
    test = frame.crossValue(at, test, false);
    testEdges(frame, page, at);
    if (!absence(page.program, source) && !nullable(page.program, source)) {
        const acquired = afterValue(frame, page, left, acquire);
        const result = afterValue(frame, page, acquired, node.installs.yes);
        return afterValue(frame, page, result, at);
    }
    frame.openChoice();
    frame.begin();
    if (acquire !== null) {
        proceed(frame, page, acquire);
    }
    const installed = node.installs.yes;
    if (installed !== null) {
        proceed(frame, page, installed);
    }
    const present = frame.end();
    const fallback = arm(frame, page, node.fallback, node.installs.no, id);
    frame.closeChoice();
    let choice = new IfValue(test, null, fallback);
    if (present.count !== 0) {
        choice.present = present;
    }
    choice.keepOption = page.body.expression(node.left.expression).type.same(page.body.expression(id).type);
    const result = frame.expression(choice);
    return afterValue(frame, page, result, at);
}

function writeConstruct(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Construct<Use>): ExpressionId | null {
    const type = page.body.expression(id).type;
    const kind = page.program.types.kind(type);
    if (kind.same(kindList)) {
        return listLiteral(frame, page, node);
    }
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<FieldInput<Use>>(part)) {
            const value = operand(frame, page, part.value);
            installField(frame, page, node.receiver, part, value);
        } else if (is<AppendRange<Use>>(part)) {
            const value = operand(frame, page, part.source);
            appendRange(frame, page, node.receiver, part, value);
        } else {
            const value = operand(frame, page, part.source);
            installGroup(frame, page, part, value);
            for (let j: uint32 = 0; j < rowCount(part.fields); j += 1) {
                const field = rowAt(part.fields, j);
                const installed = operand(frame, page, field.value);
                installField(frame, page, node.receiver, field, installed);
            }
        }
    }
    const result = completeReceiver(frame, page, node.receiver);
    proceed(frame, page, node.complete);
    return result;
}

function writeFill(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Fill): ExpressionId | null {
    return zeroArray(frame, page, node, page.body.expression(id).type);
}

function writeInterpolate(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: Interpolate<Use>,
): ExpressionId | null {
    let parts = new IdList<TemplatePart>();
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const child = rowAt(node.parts, i);
        let value = operand(frame, page, child);
        const type = page.body.expression(child.expression).type;
        const kind = page.program.types.kind(type);
        const domain = numeric(kind);
        if (domain !== null && floating(domain)) {
            let inputs = new IdList<Expression>();
            inputs.append(value);
            const args = frame.tree.expressions.run(inputs);
            value = frame.expression(new Builtin("tsonic_runtime::number_text::show", args, false));
        }
        const maximum = bound(kind);
        parts.append(frame.tree.templateParts.add(new TemplatePart(value, maximum)));
    }
    const template = new Template(frame.tree.templateParts.run(parts));
    return frame.expression(template);
}

function writeFunctionValue(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: FunctionValue<Use>,
): ExpressionId | null {
    const target = node.functionId;
    const type = page.body.expression(id).type;
    const forms = new Forms(page.program, page.layout);
    if (!is<Id<ClosureKey>>(target)) {
        const item = plain(forms, new CallableConstant(type, target));
        if (!item.form.pointer) {
            frame.tree.usage.name(item.alias);
        }
        return frame.expression(item);
    }
    const facts: borrow<Facts> = page.layout.selection.facts;
    const index = facts.bodies.closure(target);
    const effect = invocationEffect(forms, page.layout.selection.body(index, new Host()));
    const arity = new Arity(
        page.program.types.parameterCount(type),
        facts.needsExecutorValue(type),
        facts.needsExecutor(index),
    );
    const form = page.layout.arrow(page.program, type);
    const entry = new Arrow(arrowPath(type), closureName(target), arity, effect, form);
    if (rowCount(node.captures) === 0) {
        if (!form.pointer) {
            frame.tree.usage.name(entry.alias);
        }
        return frame.expression(entry);
    }
    let fields = new IdList<Initializer>();
    for (let i: uint32 = 0; i < rowCount(node.captures); i += 1) {
        const use = rowAt(node.captures, i);
        const slot = rowAt(page.layout.selection.environment(target), i);
        const supplied = operand(frame, page, use);
        const capture = deliverUnion(frame, page, use, supplied, slot.type);
        const value = captureSlot(page.layout.selection, target, i) ? frame.expression(new Optional(capture)) : capture;
        fields.append(frame.tree.initializers.add(new Initializer(localField(i), value)));
    }
    const name = environmentName(target);
    const record = new ObjectValue(concat("crate::tsonic_types::", name), frame.tree.initializers.run(fields), false);
    const object = frame.expression(record);
    if (frame.directRecord(id)) {
        return object;
    }
    frame.tree.usage.name(entry.alias);
    frame.tree.usage.store(name);
    return frame.expression(new Captured(entry, name, object, form.group === null));
}

function writeCall(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    node: Call<Use, Invocation>,
    future: boolean,
): ExpressionId | null {
    const id = use.expression;
    const value = rawCall(frame, page, node, future);
    if (value === null) {
        return null;
    }
    const kind = page.program.types.kind(page.body.expression(id).type);
    const checked = checkedValue(frame, page, node.invoke, value, kind.same(kindVoid));
    if (checked === null) {
        return null;
    }
    const invocation = eventAt(page.body, node.invoke);
    const answers = outcomesAt(page.body, invocation, frame.context);
    const completed: borrow<Outcome | null> = answers.completed;
    if (is<Impossible>(completed)) {
        written(frame, page, invocation, signalCompleted, completed);
    }
    if (kind.same(kindNever)) {
        return frame.expression(new Absurd(checked));
    }
    const saved = use.save;
    if (saved !== null && samePoint(use.observe, node.invoke)) {
        // The completion can release this very home. There is no second observation.
        bindValue(frame, page, saved, checked, false);
        proceed(frame, page, node.invoke);
        if (!samePoint(use.handoff, node.invoke)) {
            proceed(frame, page, use.handoff);
        }
        return null;
    }
    if (continues(frame, page, invocation) && !answers.completesReceiver) {
        if (answers.delivered !== null && is<Path>(completed)) {
            handled(frame, page, invocation, signalCompleted, nativeSignal);
        }
        return checked;
    }
    if (kind.same(kindVoid)) {
        frame.statement(new Evaluate(checked));
        proceed(frame, page, node.invoke);
        return null;
    }
    const result = frame.fresh();
    frame.statement(new Hold(result, checked));
    proceed(frame, page, node.invoke);
    return frame.tree.read(result);
}

function writeStart(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Start<Use>): ExpressionId | null {
    const task = operand(frame, page, node.task);
    return node.background ? frame.expression(new Launch(task, 0, "detach", null, false)) : task;
}

// Keep a direct call that borrows its parent's own storage inside the
// pinned continuation. Its arguments have already been evaluated here.
export function directFuture(frame: mut<Frame>, page: Source, use: Use): ExpressionId | null {
    const selected = page.body.expression(use.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = selected.kind;
    if (selected.reachable && is<Call<Use, Invocation>>(kind) && !kind.target.retainsTask) {
        const producer = taskBody(frame, page, kind);
        if (producer === null) {
            return null;
        }
        const future = writeCall(frame, page, use, kind, true);
        const cut = frame.boundary;
        if (future !== null && is<Point>(cut) && sameNode(cut.node, use.handoff.node)) {
            const child = page.layout.selection.body(producer, kind.target.domain);
            const taskForm = child.form;
            if (is<Task>(taskForm) && taskForm.prefix === null && callerLoan(page.program, page.layout, child)) {
                frame.crossValue(cut, future, true);
            }
        }
        const task = finishUse(frame, page, use, future, null);
        if (task === null) {
            throw new Error("Missing direct task producer");
        }
        return task;
    }
    return null;
}

function writeWait(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: Wait<Use, Suspension>,
): ExpressionId | null {
    const future = directFuture(frame, page, node.task);
    const task = future === null ? operand(frame, page, node.task) : future;
    const supplied = frame.crossValue(node.waiting.point, task, false);
    const value = awaitValue(frame, page, node.waiting, supplied, future !== null);
    return page.program.types.kind(page.body.expression(id).type).same(kindNever)
        ? frame.expression(new Absurd(value))
        : value;
}

function afterValue(frame: mut<Frame>, page: Source, value: ExpressionId, at: Point | null): ExpressionId {
    if (at === null) {
        return value;
    }
    const event = eventAt(page.body, at);
    if (!event.reachable) {
        return value;
    }
    const answers = outcomesAt(page.body, event, frame.context);
    if (!answers.completesReceiver && continues(frame, page, event)) {
        proceed(frame, page, at);
        return value;
    }
    const name = frame.fresh();
    frame.statement(new Hold(name, value));
    proceed(frame, page, at);
    return frame.tree.read(name);
}

function decisiveArm(frame: mut<Frame>, page: Source, value: boolean, install: Point | null): ExpressionId {
    frame.begin();
    const literal = frame.expression(new Truth(value));
    const result = afterValue(frame, page, literal, install);
    const block = frame.end();
    return block.count === 0 ? result : frame.expression(new TailValue(block, result));
}

function arm(frame: mut<Frame>, page: Source, use: Use, install: Point | null, result: ExpressionRef): ExpressionId {
    frame.begin();
    const answer = writeUse(frame, page, use, install);
    let value: ExpressionId;
    if (answer === null) {
        if (!page.program.types.kind(page.body.expression(use.expression).type).same(kindVoid)) {
            throw new Error("Missing selected choice value");
        }
        const elements = frame.tree.expressions.run(new IdList<Expression>());
        value = frame.expression(new Tuple(elements));
    } else {
        const source = page.body.expression(use.expression);
        const target = page.body.expression(result).type;
        const converted =
            !source.reachable || page.program.types.kind(source.type).same(kindNever)
                ? answer
                : deliverUnion(frame, page, use, answer, target);
        value = afterValue(frame, page, converted, install);
    }
    const block = frame.end();
    return block.count === 0 ? value : frame.expression(new TailValue(block, value));
}

function checkedValue(
    frame: mut<Frame>,
    page: Source,
    at: Point,
    value: ExpressionId,
    unit: boolean,
): ExpressionId | null {
    const event = eventAt(page.body, at);
    if (!event.reachable) {
        return value;
    }
    let delivered = value;
    const outcomes = outcomesAt(page.body, event, frame.context);
    const replacement = outcomes.replacement;
    const outcome: borrow<Outcome | null> = outcomes.failed;
    if (replacement !== null && !nativeReplacement(frame, page, event)) {
        if (is<Path>(outcome)) {
            const op = frame.tree.expressions.at(delivered);
            if (!is<Instruction>(op)) {
                throw new Error("Missing Rust range instruction");
            }
            const original = op.growth;
            if (original === null || !original.fails) {
                throw new Error("Missing Rust growth failure");
            }
            frame.begin();
            if (!splitSignal(frame, page, event, signalFailed, null)) {
                depart(frame, page, outcome.transfer, null, null);
                written(frame, page, event, signalFailed, outcome);
            }
            const failed = frame.end();
            const growth = new Growth(original.routine, original.fails, original.executor, failed);
            delivered = frame.expression(new Instruction(op.operation, op.inputs, op.element, op.place, growth));
        } else {
            written(frame, page, event, signalFailed, outcome);
        }
        const range = new RangeCall(event.point, delivered);
        if (!splitSignal(frame, page, event, signalReplacement, range)) {
            entryBlock(frame, page, replacement, range);
            handled(frame, page, event, signalReplacement, writtenSignal);
        }
        return null;
    }
    if (!is<Path>(outcome)) {
        written(frame, page, event, signalFailed, outcome);
        return delivered;
    }
    const exit: borrow<Departure> = outcome.transfer;
    if (
        !frame.insideFinalizer &&
        is<Raise>(exit.pending.reason) &&
        directFinish(page, exit) &&
        !is<Task | SequenceBody | AsyncSequence>(page.body.form)
    ) {
        handled(frame, page, event, signalFailed, nativeSignal);
        return delivered;
    }
    frame.begin();
    if (!splitSignal(frame, page, event, signalFailed, null)) {
        depart(frame, page, exit, null, null);
        handled(frame, page, event, signalFailed, writtenSignal);
    }
    const failed = frame.end();
    return frame.expression(new Fallible(delivered, failed, unit));
}

function listLiteral(frame: mut<Frame>, page: Source, node: Construct<Use>): ExpressionId {
    let prefix = new IdList<Expression>();
    let open = false;
    const receiver = frame.name(node.receiver);
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<FieldInput<Use>>(part)) {
            const value = operand(frame, page, part.value);
            if (open) {
                installField(frame, page, node.receiver, part, value);
            } else {
                const saved = frame.fresh();
                const type = page.body.binding(node.receiver).type;
                const element = page.program.types.argument(type, 0);
                const delivered = deliverUnion(frame, page, part.value, value, element);
                let item = new Hold(saved, delivered);
                if (coercedItem(page, element)) {
                    item.annotation = valueType(frame.tree, new Forms(page.program, page.layout), element);
                }
                frame.statement(item);
                prefix.append(frame.tree.read(saved));
                proceed(frame, page, part.install);
            }
        } else if (is<AppendRange<Use>>(part)) {
            const value = operand(frame, page, part.source);
            let source = value;
            if (!open) {
                if (!(part.whole && part.source.place !== null) && !is<Variable>(frame.tree.expressions.at(value))) {
                    const saved = frame.fresh();
                    frame.statement(new Hold(saved, value));
                    source = frame.tree.read(saved);
                }
                frame.statement(new ReserveList(receiver, source, prefix.count() + part.remaining));
                const target = frame.local(node.receiver);
                for (let j: uint32 = 0; j < prefix.count(); j += 1) {
                    frame.statement(new PushItem(target, prefix.at(j)));
                }
                open = true;
            }
            appendRange(frame, page, node.receiver, part, source);
        } else {
            throw new Error("A list receiver has a record field group");
        }
    }
    proceed(frame, page, node.complete);
    if (open) {
        return frame.local(node.receiver);
    }
    const literal = new Vector(frame.tree.expressions.run(prefix), false);
    return frame.expression(literal);
}
