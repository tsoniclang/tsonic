import { declaredAt, readHeld } from "./declared.js";
import { leaveEmpty, splitPath } from "../slots/split.js";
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
    Cast,
    Scalar,
    Conditional,
    Coalesce,
    Fill,
    FunctionValue,
    Call,
} from "@core/bodies/expressions";
import type { ThroughLoan, ExpressionKind } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import type { ExpressionRef } from "@core/bodies/structure";
import type { InstanceKey, ClosureKey } from "@core/storage/key";
import { Error, is } from "@platform/core";
import type { borrow, uint32, mut } from "@platform/core";
import { Forward } from "@program/targets/control/bodies";
import type { Submissions, Invocation } from "@program/targets/control/bodies";
import { MoveValue, SelectOnly, Lend } from "@program/targets/control/events";
import type { Location, Suspension, Use } from "@program/targets/control/events";
import { opDivide, opRemainder, opShiftLeft, opShiftRight, opShiftRightUnsigned } from "@syntax/tokens/operators";
import { kindUnion, floating, kindArray, kindList } from "@types/domains/domains";
import { division } from "../adapters/checks.js";
import { nativeCallee } from "../adapters/foreign.js";
import { deviceNumber } from "../adapters/numeric.js";
import { complete } from "../cleanup/entries.js";
import {
    takeOwner,
    deliveredType,
    deliveredRead,
    borrowedValue,
    readInput,
    backingOwner,
    readCarrier,
} from "./places.js";
import { projectField } from "./projection.js";
import { selects } from "./use.js";
import { eventAt } from "../frame/events.js";
import { invoke, reference, shown, truth, typeValue } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { type Held, exposed, heldOf, heldValue } from "../frame/held.js";
import type { Reading } from "../frame/source.js";
import { checkedOperation } from "../statements/exits.js";
import { fixedLayout } from "../types/fixed.js";
import { plainFunction, functionObject, CapturedOrigins } from "../types/receiver.js";
import { valueType } from "../types/typing.js";
import { armOut, copyLoan } from "../values/arm.js";
import { filled } from "../values/array.js";
import { settleCaptures } from "../values/captures.js";
import { constantLoan, declaredPlace, constantOperand } from "../values/constant.js";
import { typedAs, single, convert, arithmetic } from "../values/number.js";
import { InputType, typedInput, widen } from "../values/union.js";
import { UnionBase, armPlace, sharedPlace } from "../values/unions.js";
import { view } from "../values/view.js";
import { fieldAt } from "../../layout/class.js";
import { loanForm } from "../../layout/loan.js";
import { absence } from "../../layout/union.js";
import type { Expression } from "../../tree/expression.js";
import { absent } from "../../tree/literal.js";
import { Evaluate } from "../../tree/statement.js";

export function writeLiteral(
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
        ((!use.mode.owned() && selects(use)) || (use.save !== null && !reading.body.binding(use.save).mode.owned())) &&
        !loanForm(reading.program, actual, false).whole
    ) {
        return constantLoan(frame, reading, node.constant, id, !use.literalLoanEscapes);
    }
    const value = constantOperand(frame.link, reading.program, node.constant);
    if (!frame.link.tree.form(value).literal) {
        return value;
    }
    const type = valueType(frame.link, reading.body.expression(id).type);
    return typedAs(frame.link, type, value);
}

export function writeRead(frame: mut<Frame>, id: ExpressionRef, node: Read, use: Use | null): ExpressionId | null {
    const root = node.root;
    if (is<BindingRef>(root)) {
        return frame.local(root);
    }
    return declaredPlace(frame, root, use !== null && !use.mode.owned());
}

// The variable of a field whose record has been taken apart.
function ownPart(reading: Reading, frame: Frame, base: Use, field: uint32): ExpressionId | null {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(base.expression).kind;
    return is<Read>(kind) && is<BindingRef>(kind.root) ? frame.unfinished(kind.root, field) : null;
}

// The part of a value whose base is written.
export function projected(
    reading: Reading,
    frame: mut<Frame>,
    node: Projection<Use>,
    base: ExpressionId,
    use: Use | null,
): ExpressionId {
    const type = reading.body.expression(node.base.expression).type;
    const part: borrow<Field | SharedField | ArmValue | Element<Use> | ThroughLoan> = node.part;
    if (is<Field>(part)) {
        let home: ExpressionId | null = null;
        if (use !== null && is<MoveValue>(use.access)) {
            const place: borrow<Location | null> = reading.body.expression(use.expression).place;
            if (place !== null) {
                home = splitPath(reading, frame, place);
                if (home === null) {
                    const field = projectField(frame, type, part.position, base);
                    home = leaveEmpty(reading, frame, place, field) ?? field;
                }
            }
        }
        const value =
            home ??
            ownPart(reading, frame, node.base, part.position) ??
            frame.unfinished(base, part.position) ??
            projectField(frame, type, part.position, base);
        const kind = reading.program.types.kind(type);
        if (kind.same(kindList) || kind.same(kindArray)) {
            return value;
        }
        const field = fieldAt(reading.program, type, part.position);
        const source = use === null ? null : declaredAt(frame, use.expression);
        const held = heldOf(frame.link, source, field.type, field.content);
        return exposed(frame.link, value, held);
    }
    if (is<SharedField>(part)) {
        const carrier = new UnionBase(type, base, deliveredRead(reading, frame, node.base));
        const change = use !== null && !carrier.read && (use.mode.mutable() || is<SelectOnly>(use.access));
        return sharedPlace(frame, carrier, part, change);
    }
    if (is<ArmValue>(part)) {
        if (absence(reading.program, part.type)) {
            frame.statement(new Evaluate(base, false));
            return frame.link.tree.addExpression(absent);
        }
        if (use !== null && !is<MoveValue>(use.access)) {
            const carrier = new UnionBase(type, base, deliveredRead(reading, frame, node.base));
            const held: Held = carrier.read && use !== null ? readHeld(reading, frame, use.expression) : heldValue;
            if (held.parameter !== null) {
                const inside = shown(frame.link.tree, base, "value");
                return exposed(frame.link, inside, held);
            }
            return armPlace(frame.link, carrier, part.type);
        }
        const selected = is<SelectOnly>(node.base.access) || is<Lend>(node.base.access);
        const moving = use !== null && is<MoveValue>(use.access);
        const owner = moving && selected ? takeOwner(reading, frame, node.base, base) : base;
        return armOut(frame.link, type, part.type, owner);
    }
    // An element has its own operand. ThroughLoan uses the referent supplied by the input, local or field access.
    return base;
}

export function castValue(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    given: ExpressionId,
    use: Use | null,
): ExpressionId {
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(id).kind;
    if (!is<Cast<Use>>(node)) {
        throw new Error("Expected a conversion");
    }
    const moves = use !== null && is<MoveValue>(use.access) && selects(node.value);
    // What a loan shows stays with its owner. The value then gets a copy of the selected arm.
    const from = deliveredType(reading, node.value);
    const reads =
        node.value.mode.read() && reading.program.types.kind(from).same(kindUnion) && reading.program.implicit(from);
    const shows = moves && (reads || borrowedValue(reading, frame, node.value));
    const leaves = moves && !shows;
    const value = leaves ? takeOwner(reading, frame, node.value, given) : given;
    const expression = reading.body.expression(id);
    const point = node.value.handoff;
    const conversion = node.numeric;
    let result = value;
    if (conversion !== null) {
        const event = eventAt(reading.body, point);
        const where = event.check === null ? null : frame.link.place(reading.body.site(event.point));
        const converted = convert(frame.link, conversion, value, where);
        result = checkedOperation(reading, frame, event, converted, expression.type);
    } else {
        const destination = new InputType(expression.type, declaredAt(frame, id));
        const delivery = node.delivery;
        if (delivery !== null) {
            const seen = reading.program.delivery(delivery).seen;
            const visible = view(frame, delivery, value, node.value.mode.owned());
            result = typedInput(frame, seen, destination, node.value.mode.owned(), visible);
        } else {
            const owned = leaves || node.value.mode.owned();
            const loan =
                !owned && !node.value.mode.mutable() && reading.program.types.kind(expression.type).same(kindUnion);
            const operand = loan ? readInput(reading, frame, node.value, value) : value;
            result = widen(frame, from, destination, owned, operand);
            if (shows && reading.program.types.kind(expression.type).same(kindUnion)) {
                const form = loanForm(reading.program, expression.type, false);
                result = copyLoan(frame, expression.type, form, result);
            }
        }
    }
    complete(reading, frame, point);
    return result;
}

export function scalarValue(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    left: ExpressionId,
    right: ExpressionId | null,
): ExpressionId {
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(id).kind;
    if (!is<Scalar<Use>>(node)) {
        throw new Error("Expected arithmetic");
    }
    const event = eventAt(reading.body, node.compute);
    const type = reading.body.expression(id).type;
    let value = left;
    if (right === null) {
        value = single(frame.link, node.operation, left);
    } else {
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
            const place = checked ? frame.link.place(reading.body.site(event.point)) : null;
            value = arithmetic(frame.link, node.operation, left, right, place);
        }
    }
    const result = checkedOperation(reading, frame, event, value, type);
    complete(reading, frame, node.compute);
    return result;
}

export function functionValue(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    values: IdList<Expression>,
    origins: CapturedOrigins,
): ExpressionId {
    const expr = reading.body.expression(id);
    const selection: borrow<Forward | Submissions | null> = expr.kernel;
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = expr.kind;
    if (!is<FunctionValue<Use>>(node)) {
        throw new Error("Expected a function value");
    }
    const target = node.functionId;
    if (selection !== null && is<Forward>(selection)) {
        const specialized = frame.link.host(selection.number);
        return reference(frame.link.tree, specialized);
    }
    if (is<Id<ClosureKey>>(target) && frame.link.inDevice()) {
        // On the device a function is its environment. The call that takes it adds the function.
        if (values.count() === 0) {
            return truth(frame.link.tree, false);
        }
        const layout = expr.deviceLayout;
        if (layout === null) {
            throw new Error("Missing selected device function layout");
        }
        const type = fixedLayout(frame.link, layout);
        const make = typeValue(frame.link.tree, type);
        return invoke(frame.link.tree, make, values);
    }
    if (is<Id<ClosureKey>>(target)) {
        const number = frame.link.names.callables.closure(target);
        if (values.count() === 0) {
            return plainFunction(frame.link, expr.type, number);
        }
        const object = settleCaptures(frame, target, values, origins);
        return functionObject(frame.link, expr.type, number, object, origins);
    }
    if (is<Id<InstanceKey>>(target)) {
        const name = frame.link.instance(target);
        return reference(frame.link.tree, name);
    }
    return nativeCallee(frame.link, target, null, null);
}

// Whether the value comes from a call or a choice and nobody else holds it.
export function computedValue(reading: Reading, frame: Frame, use: Use): boolean {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(use.expression).kind;
    const made = is<Call<Use, Invocation>>(kind) || is<Conditional<Use>>(kind) || is<Coalesce<Use>>(kind);
    return made && !readCarrier(reading, frame, use);
}

export function writeFill(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Fill): ExpressionId | null {
    return filled(frame, reading.body.expression(id).type, null);
}
