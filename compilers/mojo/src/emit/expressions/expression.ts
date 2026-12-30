import { samePoint, type Point, BindingRef, type ExpressionRef } from "@core/bodies/structure";
import {
    takeOwner,
    deliveredType,
    loanBacking,
    deliveredRead,
    savedOperand,
    reserveBackings,
    readInput,
    observe,
    save,
    projectField,
    backingOwner,
    settle,
    called,
    partName,
} from "./places.js";
import { checkedOperation, complete, checkAt } from "../statements/exits.js";
import { decide } from "../frame/signals.js";
import { kindUnion, kindString, floating, kindArray, kindList, kindVoid } from "@types/domains/domains";
import { tagged, absence, onlyArm, scalar } from "../../layout/union.js";
import { operatorNotEqual, operatorIsNot } from "../../tree/operator.js";
import {
    integer,
    list,
    take,
    binary,
    reference,
    member,
    method0,
    type ExpressionId,
    load,
    negated,
} from "../frame/expression.js";
import { followed, movedOut } from "../slots/moved.js";
import { Error, type borrow, is, move, type uint32, type mut } from "@platform/core";
import { constantLoan, kept, inMemory, textPlace, constantOperand } from "../values/constant.js";
import { homeKept, homeStatic } from "../../layout/constant.js";
import { loanForm, loanValue } from "../../layout/loan.js";
import { insideArray, fieldInput } from "../values/packed.js";
import { UnionBase, armPlace, sharedPlace } from "./unions.js";
import type { TypeId } from "@types/rows/type-rows";
import { unionInput, test, widen } from "../values/union.js";
import { typedAs, single, convert, arithmetic, relation, operands } from "../values/number.js";
import { valueType, contentType } from "../types/typing.js";
import { type List, rowAt, rowCount } from "@platform/list";
import {
    MoveValue,
    Path,
    type Outcome,
    SelectOnly,
    CopyValue,
    Lend,
    type Suspension,
    type Use,
} from "@program/targets/control/events";
import { exposed, heldAs, holding, type Frame } from "../frame/frame.js";
import { activeCase, awaitTask } from "../suspension/resume.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { deviceLoan, deviceRead, division } from "../adapters/checks.js";
import { callInput, PreparedCall, prepareCall, handoff, invoke, formalInput, directCallee } from "./calls.js";
import { Device, type Target, type Submissions, Forward, type Invocation } from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import type { ExternalKey, InstanceKey, ClosureKey } from "@core/storage/key";
import { TextConstant } from "@core/storage/constant";
import type { Reading } from "../frame/source.js";
import {
    type ThroughLoan,
    type ExpressionKind,
    Field,
    SharedField,
    Element,
    ArmValue,
    Initializer,
    AppendRange,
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
import { deviceNumber } from "../adapters/numeric.js";
import { opDivide, opRemainder, opShiftLeft, opShiftRight, opShiftRightUnsigned } from "@syntax/tokens/operators";
import { IdList } from "@base/identity/list";
import { NumericDomain } from "@names/declarations/standard";
import { fieldAt, identity } from "../../layout/class.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { type Expression, Subscript } from "../../tree/expression.js";
import { absent, AbsentLiteral } from "../../tree/literal.js";
import { Assign, If, Evaluate, Variable } from "../../tree/statement.js";
import { newObject, runtimeCall2 } from "../adapters/apply.js";
import { nativeCallee } from "../adapters/foreign.js";
import { handoff as startTask, retained } from "../adapters/roots.js";
import { settleCaptures, captureCount } from "../types/environment.js";
import { plainFunction, valueOf } from "../types/receiver.js";
import { armOut, copiedArm } from "../values/arm.js";
import { filled } from "../values/array.js";
import { showPart, join } from "../values/text.js";
import { view } from "../values/view.js";
import { installField, appendRange, installGroup } from "./construction.js";
import { plainType } from "../../layout/shape.js";
import { relationEqual } from "@types/domains/operators";
import { runtimeSameobject } from "../../runtime/catalog.js";

export function writeUse(reading: Reading, frame: mut<Frame>, use: Use): ExpressionId | null {
    return receiveUse(reading, frame, use, false);
}

function receiveUse(reading: Reading, frame: mut<Frame>, use: Use, inspect: boolean): ExpressionId | null {
    const node = reading.body.expression(use.expression);
    const value = writeExpression(reading, frame, use.expression, use);
    if (value === null) {
        return null;
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = node.kind;
    const consumes = !inspect && use.mode.owned() && !is<SelectOnly>(use.access) && !is<Lend>(use.access);
    if (is<Construct<Use>>(kind) && use.save !== null && use.save.position === kind.receiver.position) {
        const form = reading.program.types.kind(node.type);
        if (form.same(kindList) || form.same(kindArray)) {
            complete(reading, frame, use.observe);
            if (use.convert !== null) {
                complete(reading, frame, use.convert);
            }
            return consumes ? movedOut(frame.link, node.type, value) : value;
        }
    }
    // Extraction is the transfer. The projected payload no longer names a place.
    const extracted = is<Projection<Use>>(kind) && is<ArmValue>(kind.part) && is<MoveValue>(use.access);
    const observed = extracted ? value : observe(reading, frame, use, value);
    const saved = use.save;
    let result = observed;
    if (
        saved === null &&
        !use.mode.owned() &&
        (is<CopyValue>(use.access) || is<MoveValue>(use.access)) &&
        use.wholeBacking !== null
    ) {
        result = loanBacking(reading, frame, use, observed);
    }
    if (saved !== null) {
        const storage = reading.body.binding(saved);
        const received =
            storage.mode.owned() &&
            !node.type.same(storage.type) &&
            reading.program.types.kind(storage.type).same(kindUnion)
                ? unionInput(frame, node.type, storage.type, true, observed)
                : observed;
        result = savedOperand(reading, frame, use, saved, received);
        if (is<Call<Use, Invocation>>(kind) && !samePoint(kind.invoke, use.observe)) {
            complete(reading, frame, kind.invoke);
        }
        if (consumes && storage.mode.owned()) {
            result = movedOut(frame.link, storage.type, result);
        }
    }
    const installation = is<Literal>(kind) ? kind.install : is<FunctionValue<Use>>(kind) ? kind.complete : null;
    if (installation !== null && !samePoint(installation, use.observe)) {
        complete(reading, frame, installation);
    }
    const start = frame.written();
    complete(reading, frame, use.observe);
    if (use.convert !== null) {
        complete(reading, frame, use.convert);
    }
    if (scalar(reading.program.types.kind(node.type))) {
        return frame.answered(start, result);
    }
    return is<Call<Use, Invocation>>(kind) && saved === null
        ? called(frame, node.type, use.mode, start, result)
        : result;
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
        return writeCast(reading, frame, id, node);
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

function writeLiteral(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Literal,
    use: Use | null,
): ExpressionId | null {
    const actual = reading.body.expression(id).type;
    if (
        use !== null &&
        backingOwner(reading, use) === null &&
        (!use.mode.owned() || (use.save !== null && !reading.body.binding(use.save).mode.owned())) &&
        !loanForm(reading.program, actual, false).whole
    ) {
        return constantLoan(frame, reading.program, node.constant, actual, !use.literalLoanEscapes);
    }
    const value = constantOperand(frame.link, reading.program, node.constant);
    if (!frame.link.tree.form(value).literal) {
        return value;
    }
    const type = valueType(frame.link, reading.body.expression(id).type);
    return typedAs(frame.link, type, value);
}

function writeRead(frame: mut<Frame>, id: ExpressionRef, node: Read, use: Use | null): ExpressionId | null {
    const root = node.root;
    if (is<BindingRef>(root)) {
        return frame.local(root);
    }
    const binding = frame.link.constant(root);
    const row = frame.link.program.constant(root);
    const home = frame.link.layout.bits.home(frame.link.program, row.value);
    if (home.same(homeKept)) {
        return kept(frame, binding, row.value, row.type);
    }
    if (home.same(homeStatic)) {
        return inMemory(frame.link, binding);
    }
    const value = reference(frame.link.tree, binding);
    if (use !== null && !use.mode.owned() && frame.link.program.types.kind(row.type).same(kindString)) {
        return textPlace(frame, row.value, row.type, value);
    }
    return value;
}

function writeProjection(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Projection<Use>,
    use: Use | null,
): ExpressionId | null {
    const base = required(reading, frame, node.base);
    const type = reading.body.expression(node.base.expression).type;
    const part: borrow<Field | SharedField | ArmValue | Element<Use> | ThroughLoan> = node.part;
    if (is<Field>(part)) {
        const value = projectField(frame, type, part.position, base);
        const kind = reading.program.types.kind(type);
        if (kind.same(kindList) || kind.same(kindArray)) {
            return value;
        }
        const field = fieldAt(reading.program, type, part.position);
        const held = heldAs(frame.link, field.type, field.content);
        return exposed(frame.link, value, held);
    }
    if (is<SharedField>(part)) {
        const carrier = new UnionBase(type, base, deliveredRead(reading, node.base));
        const change = use !== null && !carrier.read && (use.mode.mutable() || is<SelectOnly>(use.access));
        return sharedPlace(frame, carrier, part, change);
    }
    if (is<ArmValue>(part)) {
        if (absence(reading.program, part.type)) {
            frame.statement(new Evaluate(base, false));
            return frame.link.tree.addExpression(absent);
        }
        if (use !== null && !is<MoveValue>(use.access)) {
            const carrier = new UnionBase(type, base, deliveredRead(reading, node.base));
            return armPlace(frame.link, carrier, part.type);
        }
        const selected = is<SelectOnly>(node.base.access) || is<Lend>(node.base.access);
        const moving = use !== null && is<MoveValue>(use.access);
        const owner = moving && selected ? takeOwner(reading, frame, node.base, base) : base;
        return armOut(frame.link, type, part.type, owner);
    }
    if (is<Element<Use>>(part)) {
        const selector = required(reading, frame, part.selector);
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
    // ThroughLoan uses the referent supplied by the input, local or field access.
    return base;
}

function writeTypeTest(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: TypeTest<Use>,
): ExpressionId | null {
    const value = required(reading, frame, node.value);
    const saved = node.value.save;
    const subject = saved === null ? value : frame.local(saved);
    const result = test(reading, frame, node, subject, deliveredRead(reading, node.value));
    const point = node.value.handoff;
    const event = eventAt(reading.body, point);
    const completed: borrow<Outcome | null> = outcomesAt(event, frame.contextAt(event)).completed;
    const truthValue = is<Path>(completed) ? frame.temporary(result, false) : result;
    complete(reading, frame, point);
    return truthValue;
}

function writeCast(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Cast<Use>): ExpressionId | null {
    const value = required(reading, frame, node.value);
    const expression = reading.body.expression(id);
    const point = node.value.handoff;
    const conversion = node.numeric;
    let result = value;
    if (conversion !== null) {
        const event = eventAt(reading.body, point);
        const where = event.check === null ? null : frame.link.place(event.site);
        const converted = convert(frame.link, conversion, value, where);
        result = checkedOperation(reading, frame, event, converted, expression.type);
    } else {
        const delivery = node.delivery;
        if (delivery !== null) {
            result = view(frame, delivery, value);
        } else {
            const from = deliveredType(reading, node.value);
            const owned = node.value.mode.owned();
            const loan =
                !owned && !node.value.mode.mutable() && reading.program.types.kind(expression.type).same(kindUnion);
            const given = loan ? readInput(reading, frame, node.value, value) : value;
            result = widen(frame, from, expression.type, owned, given);
        }
    }
    complete(reading, frame, point);
    return result;
}

function writeScalar(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Scalar<Use>): ExpressionId | null {
    const left = required(reading, frame, node.left);
    const other: borrow<Use | null> = node.right;
    const event = eventAt(reading.body, node.compute);
    const type = reading.body.expression(id).type;
    let value = left;
    if (other === null) {
        value = single(frame.link, node.operation, left);
    } else {
        const right = required(reading, frame, other);
        const checked = event.check !== null;
        const device = frame.link.inDevice() && checked;
        const operator = node.operation.operator;
        const site = reading.body.expression(id).site;
        if (device && !floating(node.operation.domain) && (operator.same(opDivide) || operator.same(opRemainder))) {
            value = division(frame, node.operation, left, right, site);
        } else if (
            device &&
            (operator.same(opShiftLeft) || operator.same(opShiftRight) || operator.same(opShiftRightUnsigned))
        ) {
            value = deviceNumber(frame, node.operation, left, right, site);
        } else {
            const place = checked ? frame.link.place(event.site) : null;
            value = arithmetic(frame.link, node.operation, left, right, place);
        }
    }
    const result = checkedOperation(reading, frame, event, value, type);
    complete(reading, frame, node.compute);
    return result;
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
    return required(reading, frame, use);
}

function writeCompare(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Compare<Use>): ExpressionId | null {
    const left = inspected(reading, frame, node.left);
    const right = inspected(reading, frame, node.right);
    if (identity(reading.program, reading.body.expression(node.left.expression).type)) {
        const same = runtimeCall2(frame.link, runtimeSameobject, left, right);
        return node.relation.same(relationEqual) ? same : negated(frame.link.tree, same);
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
    const result = joinPlace(reading, frame, id, node.yes);
    const mode = heldAs(frame.link, reading.body.expression(id).type, node.yes.mode);
    const join = new Join(result, id);
    const yes = branchValue(reading, frame, join, node.yes, node.installs.yes);
    const no = branchValue(reading, frame, join, node.no, node.installs.no);
    frame.statement(new If(condition, yes, no));
    if (node.test.decision !== null) {
        complete(reading, frame, node.test.decision);
    }
    return result === null ? null : exposed(frame.link, result, mode);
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
    const result = frame.temporary(left, false);
    const condition = node.decisive ? negated(frame.link.tree, result) : result;
    const join = new Join(result, id);
    const other = branchValue(reading, frame, join, node.right, taken);
    frame.begin();
    if (direct !== null) {
        complete(reading, frame, direct);
    }
    const keep = frame.end();
    frame.statement(new If(condition, other, keep.count === 0 ? null : keep));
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
    const ownedLeft = node.left.mode.owned();
    const value = !hasFallback || kept || followed(frame.link.tree, first) ? first : frame.temporary(first, !ownedLeft);
    const needsPayload = payload !== null && !target.same(type);
    const transfer = ownedLeft && (!hasFallback || node.fallback.mode.owned());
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
        inner = method0(frame.link.tree, value, "value");
        const arm = loanForm(reading.program, payload, false);
        if (deliveredRead(reading, node.left) && !arm.whole) {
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
    }
    if (!hasFallback) {
        if (node.acquire !== null) {
            complete(reading, frame, node.acquire);
        }
        if (node.installs.yes !== null) {
            complete(reading, frame, node.installs.yes);
        }
        if (decision !== null) {
            complete(reading, frame, decision);
        }
        return inner;
    }
    const none = frame.link.tree.addExpression(absent);
    let present = binary(frame.link.tree, operatorIsNot, value, none);
    if (tagged(reading.program, type)) {
        const tag = member(frame.link.tree, value, "tag");
        const zero = integer(frame.link.tree, 0);
        present = binary(frame.link.tree, operatorNotEqual, tag, zero);
    }
    reserveBackings(reading, frame, use);
    const result = joinPlace(reading, frame, id, node.fallback);
    const mode = heldAs(frame.link, target, node.fallback.mode);
    if (is<AbsentLiteral>(frame.link.tree.expressions.at(first))) {
        // The left side is the constant `null`.
        const only = branchValue(reading, frame, new Join(result, id), node.fallback, node.installs.no);
        frame.include(only);
        if (decision !== null) {
            complete(reading, frame, decision);
        }
        return result === null ? null : exposed(frame.link, result, mode);
    }
    frame.begin();
    if (node.acquire !== null) {
        complete(reading, frame, node.acquire);
    }
    if (result !== null) {
        const selected = holding(frame.link, inner, mode);
        frame.statement(new Assign(result, selected));
    }
    if (node.installs.yes !== null) {
        complete(reading, frame, node.installs.yes);
    }
    const yes = frame.end();
    const join = new Join(result, id);
    let no = branchValue(reading, frame, join, node.fallback, node.installs.no);
    if (transfer && !kept && payload !== null && frame.link.layout.releasing.requiresPlan(type)) {
        no = afterEmpty(frame, value, no);
    }
    frame.statement(new If(present, yes, no));
    if (decision !== null) {
        complete(reading, frame, decision);
    }
    return result === null ? null : exposed(frame.link, result, mode);
}

// The arm without a value. Mojo asks for the end of the empty optional.
function afterEmpty(frame: mut<Frame>, value: ExpressionId, body: Block): Block {
    frame.begin();
    const owner = take(frame.link.tree, value);
    const end = method0(frame.link.tree, owner, "deinit_assert_empty");
    frame.statement(new Evaluate(end, true));
    frame.include(body);
    return frame.end();
}

function writeConstruct(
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
    let fields = new IdList<Expression>();
    const before = frame.unfinishedParts();
    if (collection) {
        const value = filled(frame, type);
        settle(reading, frame, node.receiver, value);
    } else {
        frame.link.initializers.append(type);
    }
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<Initializer<Use>>(part)) {
            const value = writeUse(reading, frame, part.value);
            if (value === null) {
                return null;
            }
            if (collection) {
                installField(reading, frame, node.receiver, part, value);
            } else {
                const last = i + 1 === rowCount(node.parts);
                const item = last ? value : partName(reading, frame, node.receiver, part.position, value);
                recordField(frame, type, part, item, fields);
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
                recordField(frame, type, field, named, fields);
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

function writeFill(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Fill): ExpressionId | null {
    return filled(frame, reading.body.expression(id).type);
}

function writeInterpolate(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Interpolate<Use>,
): ExpressionId | null {
    let items = new IdList<Expression>();
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        const type = reading.body.expression(part.expression).type;
        const value = inspected(reading, frame, part);
        items.append(showPart(frame, type, value));
    }
    return join(frame, items);
}

export function captureValues(reading: Reading, frame: mut<Frame>, node: FunctionValue<Use>): IdList<Expression> {
    let values = new IdList<Expression>();
    for (let i: uint32 = 0; i < rowCount(node.captures); i += 1) {
        const capture = rowAt(node.captures, i);
        const value = required(reading, frame, capture);
        values.append(value);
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
    const expr = reading.body.expression(id);
    const selection: borrow<Forward | Submissions | null> = expr.kernel;
    const target = node.functionId;
    const values = captureValues(reading, frame, node);
    if (selection !== null && is<Forward>(selection)) {
        const specialized = frame.link.host(selection.number);
        return reference(frame.link.tree, specialized);
    }
    if (is<Id<ClosureKey>>(target)) {
        const number = frame.link.names.callables.closure(target);
        if (values.count() === 0) {
            return plainFunction(frame.link, expr.type, number);
        }
        const object = settleCaptures(frame, target, values);
        return valueOf(frame.link, expr.type, number, object, null);
    }
    if (is<Id<InstanceKey>>(target)) {
        const name = frame.link.instance(target);
        return reference(frame.link.tree, name);
    }
    return nativeCallee(frame.link, target, null);
}

function deviceText(reading: Reading, call: Call<Use, Invocation>): string | null {
    const target: borrow<Target> = call.target.target;
    if (!is<Device>(call.target.domain) || !is<Id<ExternalKey>>(target)) {
        return null;
    }
    const external = reading.program.external(target);
    const effect = external.rules.effects.device;
    const role = effect === null ? "" : (effect.role ?? "");
    if (role === "has" || role === "fail") {
        const last: uint32 = rowCount(call.inputs) - 1;
        const argument = rowAt(call.inputs, last);
        const child: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(
            argument.expression,
        ).kind;
        if (!is<Literal>(child)) {
            throw new Error("Missing selected device literal");
        }
        const literal = reading.program.value(child.constant);
        if (!is<TextConstant>(literal)) {
            throw new Error("Device literal must be text");
        }
        return literal.value;
    }
    return null;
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
    const callable = callee === null || named ? null : required(reading, frame, callee);
    if (receiver !== null) {
        const value = required(reading, frame, receiver);
        args.append(callInput(reading, frame, node, receiver, value));
    }
    for (let i: uint32 = 0; i < rowCount(node.inputs); i += 1) {
        const input = rowAt(node.inputs, i);
        const value = required(reading, frame, input);
        const formal = formalInput(reading, node, i);
        if (formal !== null) {
            const actual = deliveredType(reading, input);
            const operand = formal.lent ? readInput(reading, frame, input, value) : value;
            const delivered = unionInput(frame, actual, formal.type, formal.owned, operand);
            args.append(actual.same(formal.type) ? callInput(reading, frame, node, input, delivered) : delivered);
        } else {
            args.append(callInput(reading, frame, node, input, value));
        }
    }
    let target: ExpressionId | null = null;
    if (direct === null) {
        target = prepareCall(callable, frame, expr, node, args);
    } else {
        const name = frame.link.closure(direct);
        target = reference(frame.link.tree, name);
    }
    const prepared = new PreparedCall(target, callable, direct !== null, expr.site, deviceText(reading, node));
    handoff(reading, frame, node, args);
    const value = invoke(reading, frame, node, prepared, args);
    const result = value !== null && node.target.retainsTask ? retained(frame, node.target, expr.type, value) : value;
    if (result === null || use === null || use.save === null) {
        complete(reading, frame, node.invoke);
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
        const task = writeExpression(reading, frame, node.task.expression, null);
        if (task === null) {
            throw new Error("Task observation without a value");
        }
        const value = observe(reading, frame, node.task, task);
        const event = eventAt(reading.body, node.task.observe);
        const edges = outcomesAt(event, frame.contextAt(event));
        const pending = is<Path>(edges.completed);
        const child = pending ? frame.temporary(value, false) : value;
        const start = frame.written();
        complete(reading, frame, node.task.observe);
        complete(reading, frame, node.task.handoff);
        const type = reading.body.expression(node.task.expression).type;
        const given = pending ? take(frame.link.tree, child) : called(frame, type, node.task.mode, start, child);
        return awaitTask(reading, frame, node.waiting, given);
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
function recordField(
    frame: mut<Frame>,
    type: TypeId,
    field: Initializer<Use>,
    value: ExpressionId,
    fields: mut<IdList<Expression>>,
): void {
    const row = fieldAt(frame.link.program, type, field.position);
    const held = heldAs(frame.link, row.type, row.content);
    const given = holding(frame.link, value, held);
    fields.append(fieldInput(frame.link, type, field.position, given));
}
function joinPlace(reading: Reading, frame: mut<Frame>, id: ExpressionRef, arm: Use): ExpressionId | null {
    const type = reading.body.expression(id).type;
    if (frame.link.program.types.kind(type).same(kindVoid)) {
        return null;
    }
    const form = contentType(frame.link, type, arm.mode);
    const name = frame.link.tree.bindings.add(new Binding(null));
    frame.statement(new Variable(name, form, null));
    return reference(frame.link.tree, name);
}
class Join {
    readonly target: ExpressionId | null;
    readonly expression: ExpressionRef;
    constructor(target: ExpressionId | null, expression: ExpressionRef) {
        this.target = target;
        this.expression = expression;
    }
}

function branchValue(reading: Reading, frame: mut<Frame>, join: Join, use: Use, installation: Point | null): Block {
    frame.begin();
    const value = writeUse(reading, frame, use);
    const target = join.target;
    if (value !== null) {
        if (target === null) {
            frame.statement(new Evaluate(value, false));
        } else {
            const result = reading.body.expression(join.expression).type;
            const mode = heldAs(frame.link, result, use.mode);
            const selected = holding(frame.link, value, mode);
            frame.statement(new Assign(target, selected));
        }
        complete(reading, frame, use.handoff);
        if (installation !== null) {
            complete(reading, frame, installation);
        }
    }
    return frame.end();
}

export function writeKeys(reading: Reading, frame: mut<Frame>, keys: List<Use>, at: uint32, found: ExpressionId): void {
    if (at >= rowCount(keys)) {
        return;
    }
    const key = rowAt(keys, at);
    if (!reading.body.expression(key.expression).reachable) {
        return;
    }
    const hit = required(reading, frame, key);
    frame.statement(new Assign(found, hit));
    decide(reading, frame, key.decision);
    if (at + 1 < rowCount(keys)) {
        const miss = negated(frame.link.tree, found);
        frame.begin();
        writeKeys(reading, frame, keys, at + 1, found);
        const rest = frame.end();
        if (rest.count !== 0) {
            frame.statement(new If(miss, rest, null));
        }
    }
    if (key.decision !== null) {
        complete(reading, frame, key.decision);
    }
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
        const item = unionInput(frame, source, element, true, value);
        const name = frame.link.tree.bindings.add(new Binding(null));
        frame.statement(new Variable(name, form, item));
        const place = reference(frame.link.tree, name);
        items.append(movedOut(frame.link, element, place));
        complete(reading, frame, part.install);
    }
    const array = list(frame.link.tree, items);
    const result = save(reading, frame, node.receiver, array);
    complete(reading, frame, node.complete);
    return result;
}
