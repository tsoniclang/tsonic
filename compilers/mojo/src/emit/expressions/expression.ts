import { samePoint, type Point, BindingRef, type ExpressionRef } from "@core/bodies/structure";
import {
    takeOwner,
    deliveredType,
    loanBacking,
    deliveredRead,
    originalRead,
    readsOriginal,
    savedOperand,
    reserveBackings,
    readInput,
    observe,
    projectField,
    backingOwner,
    called,
    readCarrier,
} from "./places.js";
import { checkedOperation, complete, checkAt } from "../statements/exits.js";
import { decide } from "../frame/signals.js";
import { kindAbsence, kindUnion, kindString, floating, kindArray, kindList } from "@types/domains/domains";
import { tagged, absence, onlyArm, scalar } from "../../layout/union.js";
import { operatorAnd, operatorIs, operatorNotEqual, operatorIsNot, operatorOr } from "../../tree/operator.js";
import {
    integer,
    take,
    binary,
    reference,
    member,
    method0,
    type ExpressionId,
    load,
    negated,
    invoke as invokeNative,
} from "../frame/expression.js";
import { followed, movedOut } from "../slots/moved.js";
import { Error, type borrow, is, move, type uint32, type mut } from "@platform/core";
import { constantLoan, kept, inMemory, textPlace, constantOperand } from "../values/constant.js";
import { homeKept, homeStatic } from "../../layout/constant.js";
import { loanForm, loanValue } from "../../layout/loan.js";
import { insideArray } from "../values/packed.js";
import { UnionBase, armPlace, sharedPlace } from "../values/unions.js";
import { typedInput, test, widen } from "../values/union.js";
import { typedAs, single, convert, arithmetic, relation, operands } from "../values/number.js";
import { valueType } from "../types/typing.js";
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
import {
    callInput,
    PreparedCall,
    prepareCall,
    handoff,
    invoke,
    formalInput,
    directCallee,
    directCaptures,
    separateElements,
    deviceText,
} from "./calls.js";
import { type Submissions, Forward, type Invocation } from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import type { InstanceKey, ClosureKey } from "@core/storage/key";
import type { Reading } from "../frame/source.js";
import {
    type ThroughLoan,
    type ExpressionKind,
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
import { deviceNumber } from "../adapters/numeric.js";
import { opDivide, opRemainder, opShiftLeft, opShiftRight, opShiftRightUnsigned } from "@syntax/tokens/operators";
import { IdList } from "@base/identity/list";
import { NumericDomain } from "@names/declarations/standard";
import { fieldAt, identity, nativeHandle } from "../../layout/class.js";
import type { Block } from "../../tree/block.js";
import { type Expression, Subscript } from "../../tree/expression.js";
import { absent, AbsentLiteral } from "../../tree/literal.js";
import { Assign, If, Evaluate } from "../../tree/statement.js";
import { runtimeCall2 } from "../adapters/apply.js";
import { nativeCallee } from "../adapters/foreign.js";
import { handoff as startTask, retained } from "../adapters/roots.js";
import { settleCaptures, captureCount, captureSlot } from "../types/environment.js";
import { plainFunction, valueOf } from "../types/receiver.js";
import { armOut, copiedArm } from "../values/arm.js";
import { filled } from "../values/array.js";
import { readParts, showPart, join } from "../values/text.js";
import { view } from "../values/view.js";
import { Join, afterEmpty, joinAccess, joinPlace, joined } from "./joins.js";
import { writeConstruct } from "./construction.js";
import { Growing, grown, growsInside, growsNot, growsText, growTarget, heldPart } from "./growth.js";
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
    const extracted =
        is<MoveValue>(use.access) &&
        ((is<Projection<Use>>(kind) && is<ArmValue>(kind.part)) || (is<Cast<Use>>(kind) && selects(kind.value)));
    const observed = extracted ? value : observe(reading, frame, use, value);
    const saved = use.save;
    let result = observed;
    if (
        saved === null &&
        !use.mode.owned() &&
        (is<CopyValue>(use.access) || is<MoveValue>(use.access)) &&
        use.wholeBacking !== null
    ) {
        result = readsOriginal(reading, frame, use)
            ? originalRead(reading, frame, use, observed)
            : loanBacking(reading, frame, use, observed);
    }
    if (saved !== null) {
        const storage = reading.body.binding(saved);
        const received = storage.mode.owned() ? typedInput(frame, node.type, storage.type, true, observed) : observed;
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

// The variable of a field whose record has been taken apart.
function ownPart(reading: Reading, frame: Frame, base: Use, field: uint32): ExpressionId | null {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(base.expression).kind;
    return is<Read>(kind) && is<BindingRef>(kind.root) ? frame.unfinished(kind.root, field) : null;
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
        const value =
            ownPart(reading, frame, node.base, part.position) ?? projectField(frame, type, part.position, base);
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

// The operand names a place, and nothing has left it yet.
function selects(use: Use): boolean {
    return is<SelectOnly>(use.access) || is<Lend>(use.access);
}

function writeCast(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Cast<Use>,
    use: Use | null,
): ExpressionId | null {
    const given = required(reading, frame, node.value);
    const moves = use !== null && is<MoveValue>(use.access) && selects(node.value);
    // What a loan shows stays with its owner. The value then gets a copy of the selected arm.
    const shows = moves && deliveredRead(reading, node.value);
    const leaves = moves && !shows;
    const value = leaves ? takeOwner(reading, frame, node.value, given) : given;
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
            const seen = reading.program.delivery(delivery).seen;
            const shown = view(frame, delivery, value, node.value.mode.owned());
            result = typedInput(frame, seen, expression.type, node.value.mode.owned(), shown);
        } else {
            const from = deliveredType(reading, node.value);
            const owned = leaves || node.value.mode.owned();
            const loan =
                !owned && !node.value.mode.mutable() && reading.program.types.kind(expression.type).same(kindUnion);
            const operand = loan ? readInput(reading, frame, node.value, value) : value;
            result = widen(frame, from, expression.type, owned, operand);
            if (shows && reading.program.types.kind(expression.type).same(kindUnion)) {
                const form = loanForm(reading.program, expression.type, false);
                result = copiedArm(frame.link, expression.type, form, result);
            }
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
    // A comparison only reads its operands, so a saved one stays in its name.
    const value = receiveUse(reading, frame, use, true);
    if (value === null) {
        throw new Error("Missing operand");
    }
    return value;
}

// `x is not None and x.value()[] == "one"`: the loan of a value that can be absent, against a value.
function presentCompare(
    reading: Reading,
    frame: mut<Frame>,
    node: Compare<Use>,
    left: ExpressionId,
    right: ExpressionId,
): ExpressionId | null {
    const type = deliveredType(reading, node.left);
    const arm = onlyArm(reading.program, type);
    const other = reading.body.expression(node.right.expression).type;
    if (
        arm === null ||
        onlyArm(reading.program, other) !== null ||
        reading.program.types.kind(other).same(kindAbsence) ||
        !deliveredRead(reading, node.left) ||
        loanForm(reading.program, arm, false).whole
    ) {
        return null;
    }
    const equal = node.relation.same(relationEqual);
    const once = followed(frame.link.tree, left) ? left : frame.temporary(left, false);
    const none = frame.link.tree.addExpression(absent);
    const there = binary(frame.link.tree, equal ? operatorIsNot : operatorIs, once, none);
    const pointer = method0(frame.link.tree, once, "value");
    const place = load(frame.link.tree, pointer, false);
    const same = binary(frame.link.tree, relation(node.relation), place, right);
    return binary(frame.link.tree, equal ? operatorAnd : operatorOr, there, same);
}

function writeCompare(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Compare<Use>): ExpressionId | null {
    const left = inspected(reading, frame, node.left);
    const right = inspected(reading, frame, node.right);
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
    const result = joinPlace(reading, frame, id, access);
    const mode = heldAs(frame.link, reading.body.expression(id).type, access);
    const join = new Join(result, id, access);
    const yes = branchValue(reading, frame, join, node.yes, node.installs.yes);
    const no = branchValue(reading, frame, join, node.no, node.installs.no);
    const first = endOther(reading, frame, movedArm(reading, node.no), yes);
    const second = endOther(reading, frame, movedArm(reading, node.yes), no);
    frame.statement(new If(condition, first, second));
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
    const join = new Join(result, id, node.right.mode);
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

// Whether the value comes from a call or a choice and nobody else holds it.
function computedValue(reading: Reading, use: Use): boolean {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(use.expression).kind;
    const made = is<Call<Use, Invocation>>(kind) || is<Conditional<Use>>(kind) || is<Coalesce<Use>>(kind);
    return made && !readCarrier(reading, use);
}

// The local without a name of the source whose only arm the value moves out.
function movedArm(reading: Reading, use: Use): BindingRef | null {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(use.expression).kind;
    if (is<Cast<Use>>(kind)) {
        return movedArm(reading, kind.value);
    }
    if (!is<Projection<Use>>(kind) || !is<ArmValue>(kind.part) || !is<MoveValue>(use.access)) {
        return null;
    }
    const base: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(
        kind.base.expression,
    ).kind;
    return is<Read>(base) && is<BindingRef>(base.root) ? base.root : null;
}

// One way of the choice has moved the value out of an Optional with a planned release. The other way ends the empty one.
function endOther(reading: Reading, frame: mut<Frame>, taken: BindingRef | null, other: Block): Block {
    if (taken === null) {
        return other;
    }
    const binding = reading.body.binding(taken);
    if (
        binding.declaration !== null ||
        !binding.mode.owned() ||
        frame.kept(taken) ||
        onlyArm(reading.program, binding.type) === null ||
        !frame.link.layout.releasing.requiresPlan(binding.type)
    ) {
        return other;
    }
    const place = frame.local(taken);
    return afterEmpty(frame, place, other);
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
    const given = computed && !kept && payload !== null && (planned || loanForm(reading.program, payload, false).whole);
    const lentLeft = source !== null && !reading.body.binding(source).mode.owned();
    const ownedLeft = (node.left.mode.owned() && !lentLeft) || (given && !reading.program.implicit(type));
    const value = !hasFallback || kept || followed(frame.link.tree, first) ? first : frame.temporary(first, !ownedLeft);
    const needsPayload = payload !== null && !target.same(type);
    const transfer = ownedLeft && !deliveredRead(reading, node.left) && (!hasFallback || node.fallback.mode.owned());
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
    const result = joinPlace(reading, frame, id, node.fallback.mode);
    const mode = heldAs(frame.link, target, node.fallback.mode);
    const join = new Join(result, id, node.fallback.mode);
    if (is<AbsentLiteral>(frame.link.tree.expressions.at(first))) {
        // The left side is the constant `null`.
        const only = branchValue(reading, frame, join, node.fallback, node.installs.no);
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
    let no = branchValue(reading, frame, join, node.fallback, node.installs.no);
    if (transfer && !kept && payload !== null && planned) {
        no = afterEmpty(frame, value, no);
    }
    frame.statement(new If(present, yes, no));
    if (decision !== null) {
        complete(reading, frame, decision);
    }
    return result === null ? null : exposed(frame.link, result, mode);
}

function writeFill(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Fill): ExpressionId | null {
    return filled(frame, reading.body.expression(id).type);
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
        const value = inspected(reading, frame, part);
        const shown = showPart(frame, type, value);
        items.append(way === growsNot ? shown : heldPart(frame, shown));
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
        const value = required(reading, frame, capture);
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

function readsPlaces(reading: Reading, frame: Frame, node: Call<Use, Invocation>): boolean {
    for (let i: uint32 = 0; i < rowCount(node.inputs); i += 1) {
        const input = rowAt(node.inputs, i);
        const type = reading.body.expression(input.expression).type;
        if (is<CopyValue>(input.access) && !plainType(reading.program, type) && readsOriginal(reading, frame, input)) {
            return true;
        }
    }
    return false;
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
    const callable = callee === null || named ? null : (lent ?? required(reading, frame, callee));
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
            const delivered = typedInput(frame, actual, formal.type, formal.owned, operand);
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
    if (node.bounds !== null) {
        checkAt(reading, frame, node.bounds, args.at(0));
    }
    separateElements(reading, frame, node, args);
    handoff(reading, frame, node, args);
    const value = invoke(reading, frame, node, prepared, args);
    let result = value !== null && node.target.retainsTask ? retained(frame, node.target, expr.type, value) : value;
    if (result !== null && readsPlaces(reading, frame, node)) {
        // The call reads the place itself. It stands before every later change of the place.
        result = frame.temporary(result, false);
    }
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
