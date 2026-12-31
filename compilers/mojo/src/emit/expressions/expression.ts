import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import {
    Field,
    SharedField,
    Element,
    ArmValue,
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
import type { ThroughLoan, ExpressionKind, AppendRange, Initializer } from "@core/bodies/expressions";
import { samePoint, type Point, type ExpressionRef } from "@core/bodies/structure";
import type { ClosureKey } from "@core/storage/key";
import { NumericDomain } from "@names/declarations/standard";
import { Error, is, move } from "@platform/core";
import type { borrow, uint32, mut } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Invocation } from "@program/targets/control/bodies";
import { MoveValue, Path, SelectOnly, CopyValue, Lend } from "@program/targets/control/events";
import type { Suspension, Use } from "@program/targets/control/events";
import { kindArray, kindList } from "@types/domains/domains";
import { relationEqual } from "@types/domains/operators";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeCall2, newObject } from "../adapters/apply.js";
import { deviceLoan, deviceRead } from "../adapters/checks.js";
import { handoff as startTask, retained } from "../adapters/roots.js";
import { complete } from "../cleanup/entries.js";
import { callInput, prepareCall, handoff, formalInput, directCaptures, separateElements, deviceText } from "./calls.js";
import { installField, appendRange, installGroup, RecordInputs, rangeCall } from "./construction.js";
import { grown, growsInside, growsNot, growsText, growTarget, heldPart, growsList } from "./growth.js";
import { completePresent, simpleArm } from "./joins.js";
import { Join, afterEmpty, endOther, joinAccess, joinPlace, joined, movedArm, pauses } from "./joins.js";
import {
    earlier,
    beforeParts,
    called,
    presentCompare,
    deliveredType,
    deliveredRead,
    copiedRead,
    reserveBackings,
    readInput,
    observe,
    directCallee,
    save,
    settle,
    partName,
} from "./places.js";
import { received, sameTag } from "./use.js";
import {
    writeLiteral,
    writeRead,
    writeFill,
    projected,
    castValue,
    scalarValue,
    computedValue,
    functionValue,
} from "./values.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import {
    binary,
    reference,
    member,
    method0,
    load,
    negated,
    invoke as invokeNative,
    shown,
    temporaryName,
    list,
} from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import { Growing } from "../frame/frame.js";
import type { Frame } from "../frame/frame.js";
import { exposed, heldAs, holding } from "../frame/held.js";
import { decide } from "../frame/signals.js";
import type { Reading } from "../frame/source.js";
import { PreparedCall, writeTarget } from "../operations/invoke.js";
import { followed, movedOut, onward } from "../slots/moved.js";
import { checkAt } from "../statements/exits.js";
import { activeCase, awaitTask, branch, resumed } from "../suspension/resume.js";
import { captureCount, captureSlot } from "../types/environment.js";
import { valueType } from "../types/typing.js";
import { armOut, copiedArm } from "../values/arm.js";
import { filled } from "../values/array.js";
import { relation, operands } from "../values/number.js";
import { insideArray } from "../values/packed.js";
import { readParts, showPart, join } from "../values/text.js";
import { typedInput, test, widen, presentTest } from "../values/union.js";
import { identity, nativeHandle } from "../../layout/class.js";
import { loanForm, loanValue } from "../../layout/loan.js";
import { plainType } from "../../layout/shape.js";
import { scalar, onlyArm } from "../../layout/union.js";
import { runtimeSameobject, runtimeAppendlist, runtimeAppendone } from "../../runtime/catalog.js";
import type { Block } from "../../tree/block.js";
import { Choice, Subscript, Take } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import { AbsentLiteral } from "../../tree/literal.js";
import { operatorIs, operatorIsNot, operatorAnd, operatorOr } from "../../tree/operator.js";
import { If, Evaluate, Variable, Inferred } from "../../tree/statement.js";

export function writeUse(reading: Reading, frame: mut<Frame>, use: Use): ExpressionId | null {
    return receiveUse(reading, frame, use, false);
}

function receiveUse(reading: Reading, frame: mut<Frame>, use: Use, inspect: boolean): ExpressionId | null {
    const value = writeExpression(reading, frame, use.expression, use);
    return value === null ? null : received(reading, frame, use, value, inspect);
}

export function writeExpression(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    use: Use | null,
): ExpressionId | null {
    if (!reading.body.expression(id).reachable) {
        return null;
    }
    return writeExpressionForm(reading, frame, id, use);
}

function writeExpressionForm(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    use: Use | null,
): ExpressionId | null {
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(id).kind;
    if (is<Literal>(node)) {
        return writeLiteral(reading, frame, id, node, use);
    }
    if (is<Read>(node)) {
        const result = writeRead(frame, id, node, use);
        if (result !== null && node.acquire !== null) {
            complete(reading, frame, node.acquire);
        }
        return result;
    }
    if (is<Projection<Use>>(node)) {
        const result = writeProjection(reading, frame, id, node, use);
        if (result !== null && node.acquire !== null) {
            complete(reading, frame, node.acquire);
        }
        return result;
    }
    if (is<TypeTest<Use>>(node)) {
        return writeTypeTest(reading, frame, id, node);
    }
    if (is<Cast<Use>>(node)) {
        return writeCast(reading, frame, id, node, use);
    }
    if (is<Scalar<Use>>(node)) {
        return writeScalar(reading, frame, id, node);
    }
    if (is<Negate<Use>>(node)) {
        return writeNegate(reading, frame, id, node);
    }
    if (is<Compare<Use>>(node)) {
        return writeCompare(reading, frame, id, node);
    }
    if (is<Prefix<Use>>(node)) {
        return writePrefix(reading, frame, id, node);
    }
    if (is<Conditional<Use>>(node)) {
        return writeConditional(reading, frame, id, node, use);
    }
    if (is<ShortCircuit<Use>>(node)) {
        return writeShortCircuit(reading, frame, id, node);
    }
    if (is<Coalesce<Use>>(node)) {
        return writeCoalesce(reading, frame, id, node, use);
    }
    if (is<Construct<Use>>(node)) {
        return writeConstruct(reading, frame, id, node);
    }
    if (is<Fill>(node)) {
        return writeFill(reading, frame, id, node);
    }
    if (is<Interpolate<Use>>(node)) {
        return writeInterpolate(reading, frame, id, node);
    }
    if (is<FunctionValue<Use>>(node)) {
        return writeFunctionValue(reading, frame, id, node);
    }
    if (is<Call<Use, Invocation>>(node)) {
        return writeCall(reading, frame, id, node, use);
    }
    if (is<Start<Use>>(node)) {
        return writeStart(reading, frame, id, node);
    }
    return writeWait(reading, frame, id, node);
}

function writeProjection(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Projection<Use>,
    use: Use | null,
): ExpressionId | null {
    let base = required(reading, frame, node.base);
    const part: borrow<Field | SharedField | ArmValue | Element<Use> | ThroughLoan> = node.part;
    if (is<Element<Use>>(part)) {
        const start = frame.written();
        const selector = required(reading, frame, part.selector);
        base = earlier(reading, frame, start, node.base, base);
        const checked = checkAt(reading, frame, part.bounds, base);
        const path = frame.packed(base);
        if (path !== null) {
            const selected = followed(frame.link.tree, selector) ? selector : frame.temporary(selector, false);
            const next = insideArray(frame.link, path, selected, reading.body.expression(id).type);
            return frame.packedValue(next);
        }
        const element = frame.link.tree.addExpression(new Subscript(base, selector));
        if (checked === null) {
            return element;
        }
        const resultType = reading.body.expression(id).type;
        if (use !== null && (is<Lend>(use.access) || is<SelectOnly>(use.access))) {
            return deviceLoan(frame, resultType, element, checked, use.mode.mutable());
        }
        return deviceRead(frame, resultType, element, checked);
    }
    return projected(reading, frame, node, base, use);
}

function writeTypeTest(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: TypeTest<Use>,
): ExpressionId | null {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(
        node.value.expression,
    ).kind;
    let value: ExpressionId;
    if (is<Cast<Use>>(kind) && sameTag(reading, frame, node.value, kind)) {
        const given = required(reading, frame, kind.value);
        const loan = readInput(reading, frame, kind.value, given);
        complete(reading, frame, kind.value.handoff);
        value = received(reading, frame, node.value, loan, true);
    } else {
        value = required(reading, frame, node.value);
    }
    const saved = node.value.save;
    const subject = saved === null ? value : frame.local(saved);
    const read = deliveredRead(reading, frame, node.value);
    const result = test(reading, frame, node, subject, read);
    const point = node.value.handoff;
    const start = frame.written();
    complete(reading, frame, point);
    return frame.answered(start, result);
}

function writeCast(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Cast<Use>,
    use: Use | null,
): ExpressionId | null {
    const given = required(reading, frame, node.value);
    return castValue(reading, frame, id, given, use);
}

function writeScalar(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Scalar<Use>): ExpressionId | null {
    const first = required(reading, frame, node.left);
    const start = frame.written();
    const other: borrow<Use | null> = node.right;
    const right = other === null ? null : required(reading, frame, other);
    const left = earlier(reading, frame, start, node.left, first);
    return scalarValue(reading, frame, id, left, right);
}

function writeNegate(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Negate<Use>): ExpressionId | null {
    const value = required(reading, frame, node.value);
    return negated(frame.link.tree, value);
}

// An operand that the operation only reads. It gets no copy of its own.
function inspected(reading: Reading, frame: mut<Frame>, use: Use): ExpressionId {
    if (use.save === null && is<CopyValue>(use.access) && use.place !== null) {
        const value = writeExpression(reading, frame, use.expression, use);
        if (value === null) {
            throw new Error("Missing operand");
        }
        complete(reading, frame, use.observe);
        return value;
    }
    // A comparison only reads its operands, so a saved one stays in its name.
    const value = receiveUse(reading, frame, use, true);
    if (value === null) {
        throw new Error("Missing operand");
    }
    return value;
}

function writeCompare(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Compare<Use>): ExpressionId | null {
    const first = inspected(reading, frame, node.left);
    const start = frame.written();
    const right = inspected(reading, frame, node.right);
    const left = earlier(reading, frame, start, node.left, first);
    if (identity(reading.program, reading.body.expression(node.left.expression).type)) {
        const same = runtimeCall2(frame.link, runtimeSameobject, left, right);
        return node.relation.same(relationEqual) ? same : negated(frame.link.tree, same);
    }
    if (nativeHandle(reading.program, reading.body.expression(node.left.expression).type)) {
        // The handle of an imported class says itself whether it is the same object.
        const same = node.relation.same(relationEqual);
        return binary(frame.link.tree, same ? operatorIs : operatorIsNot, left, right);
    }
    const present = presentCompare(reading, frame, node, left, right);
    if (present !== null) {
        return present;
    }
    const op = relation(node.relation);
    const subject = node.subject;
    if (is<NumericDomain>(subject)) {
        return operands(frame.link, subject, op, left, right);
    }
    return binary(frame.link.tree, op, left, right);
}

function writePrefix(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Prefix<Use>): ExpressionId | null {
    for (let i: uint32 = 0; i < rowCount(node.effects); i += 1) {
        const effect = rowAt(node.effects, i);
        const value = writeUse(reading, frame, effect);
        if (value !== null) {
            frame.statement(new Evaluate(value, false));
        }
        complete(reading, frame, effect.handoff);
    }
    return writeUse(reading, frame, node.result);
}

function writeConditional(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Conditional<Use>,
    use: Use | null,
): ExpressionId | null {
    const condition = required(reading, frame, node.test);
    decide(reading, frame, node.test.decision);
    const yesLive = reading.body.expression(node.yes.expression).reachable;
    const noLive = reading.body.expression(node.no.expression).reachable;
    if (!yesLive || !noLive) {
        frame.statement(new Evaluate(condition, false));
        if (!yesLive && !noLive) {
            return null;
        }
        const selected: borrow<Use> = yesLive ? node.yes : node.no;
        const value = writeUse(reading, frame, selected);
        const installation = yesLive ? node.installs.yes : node.installs.no;
        if (value !== null) {
            complete(reading, frame, selected.handoff);
            if (installation !== null) {
                complete(reading, frame, installation);
            }
        }
        if (node.test.decision !== null) {
            complete(reading, frame, node.test.decision);
        }
        return value;
    }
    reserveBackings(reading, frame, use);
    const access = joinAccess(node.yes, node.no);
    const before = frame.written();
    const result = joinPlace(reading, frame, id, access);
    const mode = heldAs(frame.link, reading.body.expression(id).type, access);
    const waits = pauses(frame, id);
    const join = new Join(result, waits, id, access);
    const start = frame.mark();
    const yes = branchValue(reading, frame, join, node.yes, node.installs.yes);
    const middle = frame.mark();
    const no = branchValue(reading, frame, join, node.no, node.installs.no);
    const first = endOther(reading, frame, movedArm(reading, node.no), yes);
    const second = endOther(reading, frame, movedArm(reading, node.yes), no);
    if (result !== null && !waits && scalar(reading.program.types.kind(reading.body.expression(id).type))) {
        const chosen = simpleArm(frame, first, result);
        const other = simpleArm(frame, second, result);
        if (chosen !== null && other !== null && frame.takeDeclaration(before) !== null) {
            const native = frame.link.tree.addExpression(new Choice(condition, chosen, other));
            const at = frame.written();
            if (node.test.decision !== null) {
                complete(reading, frame, node.test.decision);
            }
            return frame.answered(at, native);
        }
    }
    branch(frame, start, middle, new If(condition, first, second));
    if (node.test.decision !== null) {
        complete(reading, frame, node.test.decision);
    }
    const answer = join.result(frame);
    return answer === null ? null : exposed(frame.link, answer, mode);
}

function writeShortCircuit(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: ShortCircuit<Use>,
): ExpressionId | null {
    const left = required(reading, frame, node.left);
    const point = node.left.decision;
    decide(reading, frame, point);
    const direct = node.decisive ? node.installs.yes : node.installs.no;
    const taken = node.decisive ? node.installs.no : node.installs.yes;
    if (!reading.body.expression(node.right.expression).reachable) {
        if (direct !== null) {
            complete(reading, frame, direct);
        }
        if (point !== null) {
            complete(reading, frame, point);
        }
        return left;
    }
    const name = pauses(frame, id) ? null : frame.proposed(reading.body.expression(id).names);
    const result = name === null ? frame.choice(left) : reference(frame.link.tree, name);
    const join = new Join(result, false, id, node.right.mode);
    const start = frame.mark();
    const other = branchValue(reading, frame, join, node.right, taken);
    frame.begin();
    if (direct !== null) {
        complete(reading, frame, direct);
    }
    const keep = frame.end();
    const end = frame.mark();
    if (name !== null) {
        const right = simpleArm(frame, other, result);
        if (right !== null && keep.count === 0 && start === end) {
            const operation = node.decisive ? operatorOr : operatorAnd;
            const value = binary(frame.link.tree, operation, left, right);
            const before = frame.written();
            if (point !== null) {
                complete(reading, frame, point);
            }
            return frame.answered(before, value);
        }
        frame.statement(new Inferred(name, left, false));
    }
    const condition = node.decisive ? negated(frame.link.tree, result) : result;
    resumed(frame, start, end, new If(condition, other, keep));
    if (point !== null) {
        complete(reading, frame, point);
    }
    return result;
}

function writeCoalesce(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Coalesce<Use>,
    use: Use | null,
): ExpressionId | null {
    const source = node.left.save;
    const kept = source !== null && frame.kept(source);
    const first = receiveUse(reading, frame, node.left, kept);
    if (first === null) {
        return null;
    }
    const decision = node.left.decision;
    decide(reading, frame, decision);
    const type = reading.body.expression(node.left.expression).type;
    const target = reading.body.expression(id).type;
    const payload = onlyArm(reading.program, type);
    const hasFallback = reading.body.expression(node.fallback.expression).reachable;
    // A call can give a class with a loan in it. Mojo moves that value, and nobody else holds it.
    const computed = computedValue(reading, node.left);
    const planned = frame.link.layout.releasing.requiresPlan(type);
    const given =
        computed &&
        !kept &&
        payload !== null &&
        (target.same(type) || planned || loanForm(reading.program, payload, false).whole);
    const lentLeft = source !== null && !reading.body.binding(source).mode.owned();
    const ownedLeft = (node.left.mode.owned() && !lentLeft) || (given && !reading.program.implicit(type));
    const value = !hasFallback || kept || followed(frame.link.tree, first) ? first : frame.temporary(first, !ownedLeft);
    const needsPayload = payload !== null && !target.same(type);
    const readLeft = deliveredRead(reading, frame, node.left);
    const transfer = ownedLeft && !readLeft && (!hasFallback || node.fallback.mode.owned());
    let inner = value;
    if (transfer) {
        if (kept && source !== null) {
            const home = frame.home(source);
            inner = method0(frame.link.tree, home, "take");
        } else if (followed(frame.link.tree, value)) {
            inner = movedOut(frame.link, type, value);
        }
    }
    if (payload !== null && needsPayload && transfer) {
        inner = armOut(frame.link, type, payload, inner);
    } else if (payload !== null && needsPayload) {
        inner = shown(frame.link.tree, value, "value");
        const arm = loanForm(reading.program, payload, false);
        if (readLeft && !arm.whole) {
            inner = load(frame.link.tree, inner, false);
        }
        if (hasFallback && node.fallback.mode.owned() && !plainType(reading.program, payload)) {
            inner = method0(frame.link.tree, inner, "copy");
        }
    } else if (!target.same(type)) {
        inner = widen(frame, type, target, transfer, inner);
        const lent = loanForm(reading.program, target, false);
        if (hasFallback && !transfer && node.fallback.mode.owned() && !lent.same(loanValue)) {
            inner = copiedArm(frame.link, target, lent, inner);
        }
    } else if (hasFallback && !transfer && node.fallback.mode.owned()) {
        inner = copiedRead(reading, frame, type, inner, readLeft);
    }
    if (!hasFallback) {
        completePresent(reading, frame, node);
        return inner;
    }
    const present = presentTest(frame.link, type, value, readLeft);
    reserveBackings(reading, frame, use);
    const result = joinPlace(reading, frame, id, node.fallback.mode);
    const mode = heldAs(frame.link, target, node.fallback.mode);
    const waits = pauses(frame, id);
    const join = new Join(result, waits, id, node.fallback.mode);
    if (is<AbsentLiteral>(frame.link.tree.expressions.at(first))) {
        // The left side is the constant `null`.
        const only = branchValue(reading, frame, join, node.fallback, node.installs.no);
        frame.include(only);
        if (decision !== null) {
            complete(reading, frame, decision);
        }
        const answer = join.result(frame);
        return answer === null ? null : exposed(frame.link, answer, mode);
    }
    frame.begin();
    if (node.acquire !== null) {
        complete(reading, frame, node.acquire);
    }
    if (result !== null) {
        const selected = holding(frame.link, inner, mode);
        join.give(frame, selected);
    }
    if (node.installs.yes !== null) {
        complete(reading, frame, node.installs.yes);
    }
    const yes = frame.end();
    const start = frame.mark();
    let no = branchValue(reading, frame, join, node.fallback, node.installs.no);
    const emptied = transfer && !kept && payload !== null && planned;
    if (waits) {
        // The left side is not read again when the fallback goes on.
        const absence = negated(frame.link.tree, present);
        const lacks = frame.choice(absence);
        const has = negated(frame.link.tree, lacks);
        frame.begin();
        const empty = frame.end();
        const rest = emptied ? afterEmpty(frame, value, empty) : null;
        const end = frame.mark();
        frame.statement(new If(has, yes, rest));
        resumed(frame, start, end, new If(lacks, no, null));
    } else {
        no = emptied ? afterEmpty(frame, value, no) : no;
        frame.statement(new If(present, yes, no));
    }
    if (decision !== null) {
        complete(reading, frame, decision);
    }
    const answer = join.result(frame);
    return answer === null ? null : exposed(frame.link, answer, mode);
}

// The first part is the content that grows, so it is not copied. Where the place holds a union, it is one arm of it.
export function growFrom(reading: Reading, frame: mut<Frame>, id: ExpressionRef, first: Use): void {
    const growing = frame.growing;
    if (growing !== null && growsInside(reading, frame, id)) {
        const inside = writeExpression(reading, frame, first.expression, first);
        if (inside !== null) {
            frame.growing = new Growing(growing.store, inside);
        }
    }
    complete(reading, frame, first.observe);
    if (first.convert !== null) {
        complete(reading, frame, first.convert);
    }
}

function writeInterpolate(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Interpolate<Use>,
): ExpressionId | null {
    const way = growsText(reading, frame, id, node);
    let items = new IdList<Expression>();
    if (way !== growsNot) {
        growFrom(reading, frame, id, rowAt(node.parts, 0));
    }
    for (let i: uint32 = way === growsNot ? 0 : 1; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        const type = reading.body.expression(part.expression).type;
        const start = frame.written();
        const value = inspected(reading, frame, part);
        if (way === growsNot) {
            beforeParts(reading, frame, start, node.parts, items);
        }
        const piece = showPart(frame, type, value);
        items.append(way === growsNot ? piece : heldPart(frame, piece));
    }
    if (way !== growsNot) {
        const type = reading.body.expression(id).type;
        const target = growTarget(frame, way, type);
        const parts = readParts(frame, items);
        const write = member(frame.link.tree, target, "write");
        let calls = new IdList<Expression>();
        if (parts.count() !== 0) {
            const written = invokeNative(frame.link.tree, write, parts);
            calls.append(written);
        }
        return grown(frame, way, type, target, calls);
    }
    return join(frame, items);
}

export function captureValues(reading: Reading, frame: mut<Frame>, node: FunctionValue<Use>): IdList<Expression> {
    let values = new IdList<Expression>();
    for (let i: uint32 = 0; i < rowCount(node.captures); i += 1) {
        const capture = rowAt(node.captures, i);
        const start = frame.written();
        const value = required(reading, frame, capture);
        beforeParts(reading, frame, start, node.captures, values);
        const target = node.functionId;
        const slot = is<Id<ClosureKey>>(target) ? captureSlot(frame.link, target, i) : null;
        if (slot === null) {
            values.append(value);
        } else {
            const lent = !slot.content.owned() && !slot.content.mutable();
            const operand = lent ? readInput(reading, frame, capture, value) : value;
            const source = deliveredType(reading, capture);
            values.append(typedInput(frame, source, slot.type, slot.content.owned(), operand));
        }
        complete(reading, frame, capture.handoff);
    }
    return move(values);
}

function writeFunctionValue(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: FunctionValue<Use>,
): ExpressionId | null {
    const values = captureValues(reading, frame, node);
    return functionValue(reading, frame, id, values);
}

function writeCall(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Call<Use, Invocation>,
    use: Use | null,
): ExpressionId | null {
    const expr = reading.body.expression(id);
    const callee: borrow<Use | null> = node.callee;
    const receiver: borrow<Use | null> = node.receiver;
    let args = new IdList<Expression>();
    const direct = directCallee(reading, frame, node);
    const named = direct !== null && captureCount(frame.link, direct) === 0;
    const lent = callee === null || direct === null ? null : directCaptures(reading, frame, callee, direct);
    let callable = callee === null || named ? null : (lent ?? required(reading, frame, callee));
    const preparedAt = frame.written();
    if (receiver !== null) {
        const value = required(reading, frame, receiver);
        args.append(callInput(reading, frame, node, receiver, value));
    }
    for (let i: uint32 = 0; i < rowCount(node.inputs); i += 1) {
        const input = rowAt(node.inputs, i);
        const start = frame.written();
        const value = required(reading, frame, input);
        beforeParts(reading, frame, start, node, args);
        const formal = formalInput(reading, node, i);
        if (formal !== null) {
            const actual = deliveredType(reading, input);
            const operand = formal.lent ? readInput(reading, frame, input, value) : value;
            const delivered = typedInput(frame, actual, formal.type, formal.owned, operand);
            args.append(actual.same(formal.type) ? callInput(reading, frame, node, input, delivered) : delivered);
        } else {
            args.append(callInput(reading, frame, node, input, value));
        }
    }
    if (callee !== null && callable !== null) {
        callable = earlier(reading, frame, preparedAt, callee, callable);
    }
    let target: ExpressionId | null = null;
    if (direct === null) {
        target = prepareCall(callable, frame, expr, node, args);
    } else {
        const name = frame.link.closure(direct);
        target = reference(frame.link.tree, name);
    }
    const prepared = new PreparedCall(target, callable, direct !== null, expr.site, deviceText(reading, node));
    if (node.bounds !== null) {
        checkAt(reading, frame, node.bounds, args.at(0));
    }
    separateElements(reading, frame, node, args);
    handoff(reading, frame, node, args);
    const value = writeTarget(reading, frame, node, prepared, args);
    const result = value !== null && node.target.retainsTask ? retained(frame, node.target, expr.type, value) : value;
    if (result === null || use === null || use.save === null) {
        const start = frame.written();
        complete(reading, frame, node.invoke);
        if (result !== null && use !== null) {
            return called(frame, expr.type, use.mode, start, result);
        }
    }
    return result;
}

function writeStart(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Start<Use>): ExpressionId | null {
    const task = required(reading, frame, node.task);
    const type = reading.body.expression(node.task.expression).type;
    return startTask(frame.link, type, task, frame.loop, node.background);
}

function writeWait(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Wait<Use, Suspension>,
): ExpressionId | null {
    const saved = node.task.save;
    const outstanding = activeCase(frame, node.waiting).outstanding;
    if (saved !== null && outstanding !== null && saved.position === outstanding.position) {
        const observation = eventAt(reading.body, node.task.observe);
        const transfer = eventAt(reading.body, node.task.handoff);
        const observed = outcomesAt(observation, frame.contextAt(observation));
        const handed = outcomesAt(transfer, frame.contextAt(transfer));
        if (!is<Path>(observed.completed) && !is<Path>(handed.completed)) {
            const task = writeExpression(reading, frame, node.task.expression, null);
            if (task === null) {
                throw new Error("Task observation without a value");
            }
            const value = observe(reading, frame, node.task, task);
            complete(reading, frame, node.task.observe);
            complete(reading, frame, node.task.handoff);
            return awaitTask(reading, frame, node.waiting, value);
        }
    }
    const task = required(reading, frame, node.task);
    complete(reading, frame, node.task.handoff);
    return awaitTask(reading, frame, node.waiting, task);
}

export function required(reading: Reading, frame: mut<Frame>, use: Use): ExpressionId {
    const result = writeUse(reading, frame, use);
    if (result === null) {
        throw new Error("A value operand has no native value");
    }
    return result;
}

function branchValue(reading: Reading, frame: mut<Frame>, join: Join, use: Use, installation: Point | null): Block {
    frame.begin();
    const value = writeUse(reading, frame, use);
    const target = join.target;
    if (value !== null) {
        if (target === null) {
            frame.statement(new Evaluate(value, false));
        } else {
            joined(reading, frame, join, use, value);
        }
        complete(reading, frame, use.handoff);
        if (installation !== null) {
            complete(reading, frame, installation);
        }
    }
    return frame.end();
}

export function writeConstruct(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Construct<Use>,
): ExpressionId | null {
    const type = reading.body.expression(id).type;
    const kind = frame.link.program.types.kind(type);
    if (kind.same(kindArray) && rowCount(node.parts) !== 0 && !reading.body.binding(node.receiver).storage.partial) {
        let direct = true;
        for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
            if (!is<Initializer<Use>>(rowAt(node.parts, i))) {
                direct = false;
                break;
            }
        }
        if (direct) {
            return arrayLiteral(reading, frame, node, type);
        }
    }
    const collection = kind.same(kindArray) || kind.same(kindList);
    const way = kind.same(kindList) ? growsList(reading, frame, id, node) : growsNot;
    if (way !== growsNot) {
        return extendPlace(reading, frame, id, node, way);
    }
    let fields = new IdList<Expression>();
    const record = new RecordInputs(frame, type, node);
    const before = frame.unfinishedParts();
    let start: uint32 = 0;
    if (kind.same(kindList)) {
        const count = listStart(reading, frame, node, type);
        if (count === null) {
            return null;
        }
        start = count;
    } else if (collection) {
        const value = filled(frame, type, reading.body.binding(node.receiver).declared);
        settle(reading, frame, node.receiver, value);
    }
    for (let i: uint32 = start; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<Initializer<Use>>(part)) {
            const value = writeUse(reading, frame, part.value);
            if (value === null) {
                return null;
            }
            if (collection) {
                installField(reading, frame, node.receiver, part, value);
                complete(reading, frame, part.install);
            } else {
                const last = i + 1 === rowCount(node.parts);
                const item = last ? value : partName(reading, frame, node.receiver, part.position, value);
                record.add(frame, part, item, fields);
                complete(reading, frame, part.install);
            }
        } else if (is<AppendRange<Use>>(part)) {
            const value = writeUse(reading, frame, part.source);
            if (value === null) {
                return null;
            }
            appendRange(reading, frame, node.receiver, part, value);
        } else {
            const value = writeUse(reading, frame, part.source);
            if (value === null) {
                return null;
            }
            installGroup(reading, frame, part, value);
            for (let j: uint32 = 0; j < rowCount(part.fields); j += 1) {
                const field = rowAt(part.fields, j);
                const saved = field.value.save;
                let item: ExpressionId | null = null;
                if (saved !== null && rowCount(part.parts) !== 0) {
                    const source = frame.local(saved);
                    const type = reading.body.binding(saved).type;
                    item = is<MoveValue>(field.value.access) ? movedOut(frame.link, type, source) : source;
                    complete(reading, frame, field.value.observe);
                } else {
                    item = writeUse(reading, frame, field.value);
                }
                if (item === null) {
                    return null;
                }
                const named = partName(reading, frame, node.receiver, field.position, item);
                record.add(frame, field, named, fields);
                complete(reading, frame, field.install);
            }
        }
    }
    complete(reading, frame, node.complete);
    if (collection) {
        return frame.local(node.receiver);
    }
    frame.finishParts(before);
    return newObject(frame.link, type, move(fields));
}

// The parts behind the spread of the granted list. A spread that is not the last part starts a list of its own.
function extendPlace(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Construct<Use>,
    way: uint32,
): ExpressionId | null {
    const type = reading.body.expression(id).type;
    const element = reading.program.types.argument(type, 0);
    const first = rowAt(node.parts, 0);
    if (!is<AppendRange<Use>>(first)) {
        throw new Error("The grown list needs its spread");
    }
    growFrom(reading, frame, id, first.source);
    complete(reading, frame, first.install);
    let items = new IdList<Expression>();
    let last: ExpressionId | null = null;
    let collected = false;
    for (let i: uint32 = 1; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        const final = i + 1 === rowCount(node.parts);
        if (is<Initializer<Use>>(part)) {
            const value = writeUse(reading, frame, part.value);
            if (value === null) {
                return null;
            }
            if (collected) {
                installField(reading, frame, node.receiver, part, value);
                complete(reading, frame, part.install);
            } else {
                const source = deliveredType(reading, part.value);
                const item = typedInput(frame, source, element, true, value);
                // Even the last operand may fail or read the original list.
                const held = heldPart(frame, item);
                items.append(frame.link.tree.form(held).literal ? held : movedOut(frame.link, element, held));
                complete(reading, frame, part.install);
            }
        } else if (is<AppendRange<Use>>(part)) {
            const value = writeUse(reading, frame, part.source);
            if (value === null) {
                return null;
            }
            if (final && !collected) {
                const held = heldPart(frame, value);
                last = is<MoveValue>(part.source.access)
                    ? movedOut(frame.link, deliveredType(reading, part.source), held)
                    : held;
                complete(reading, frame, part.install);
            } else {
                if (!collected) {
                    collected = true;
                    const fresh = filled(frame, type, reading.body.binding(node.receiver).declared);
                    settle(reading, frame, node.receiver, fresh);
                }
                appendRange(reading, frame, node.receiver, part, value);
            }
        }
    }
    complete(reading, frame, node.complete);
    const target = growTarget(frame, way, type);
    let calls = new IdList<Expression>();
    for (let i: uint32 = 0; i < items.count(); i += 1) {
        const item = items.at(i);
        calls.append(runtimeCall2(frame.link, runtimeAppendone, target, item));
    }
    const range = rowAt(node.parts, rowCount(node.parts) - 1);
    if (last !== null && is<AppendRange<Use>>(range)) {
        calls.append(rangeCall(reading, frame, target, range, last));
    }
    if (collected) {
        const list = frame.local(node.receiver);
        const whole = movedOut(frame.link, type, list);
        calls.append(runtimeCall2(frame.link, runtimeAppendlist, target, whole));
    }
    return grown(frame, way, type, target, calls);
}

// ArrayBuild takes all leading operands together. Until then failure and suspension still see their original homes.
function listStart(reading: Reading, frame: mut<Frame>, node: Construct<Use>, type: TypeId): uint32 | null {
    let items = new IdList<Expression>();
    let install: Point | null = null;
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (!is<Initializer<Use>>(part)) {
            break;
        }
        if (install !== null && !samePoint(install, part.install)) {
            break;
        }
        install = part.install;
        const value = writeUse(reading, frame, part.value);
        if (value === null) {
            return null;
        }
        if (part.value.save !== null || frame.link.tree.form(value).literal) {
            items.append(value);
        } else {
            const source = deliveredType(reading, part.value);
            const item = heldPart(frame, value);
            items.append(onward(frame.link, source, item));
        }
    }
    const fresh = filled(frame, type, reading.body.binding(node.receiver).declared);
    settle(reading, frame, node.receiver, fresh);
    for (let i: uint32 = 0; i < items.count(); i += 1) {
        const part = rowAt(node.parts, i);
        if (!is<Initializer<Use>>(part)) {
            throw new Error("A leading list element must be an initializer");
        }
        installField(reading, frame, node.receiver, part, items.at(i));
    }
    if (install !== null) {
        complete(reading, frame, install);
    }
    return items.count();
}

function arrayLiteral(reading: Reading, frame: mut<Frame>, node: Construct<Use>, type: TypeId): ExpressionId | null {
    const element = reading.program.types.argument(type, 0);
    const form = valueType(frame.link, element);
    let items = new IdList<Expression>();
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (!is<Initializer<Use>>(part)) {
            throw new Error("Only individual initializers form a fixed array literal");
        }
        const value = writeUse(reading, frame, part.value);
        if (value === null) {
            return null;
        }
        const source = deliveredType(reading, part.value);
        const item = typedInput(frame, source, element, true, value);
        const row = frame.link.tree.expressions.at(item);
        // A later failure still names the prepared element. Move it only when
        // all elements have evaluated and the literal takes ownership.
        if (is<Take>(row) && temporaryName(frame.link.tree, row.place)) {
            items.append(item);
        } else {
            const expression = reading.body.expression(part.value.expression);
            const name = frame.proposed(expression.names);
            frame.statement(new Variable(name, form, item));
            const place = reference(frame.link.tree, name);
            items.append(movedOut(frame.link, element, place));
        }
        complete(reading, frame, part.install);
    }
    const array = list(frame.link.tree, items);
    const result = save(reading, frame, node.receiver, array);
    complete(reading, frame, node.complete);
    return result;
}
