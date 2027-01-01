import { Literal, Read, type ExpressionKind } from "@core/bodies/expressions";
import { homeKept, homeStatic } from "../../layout/constant.js";
import { IdList } from "@base/identity/list";
import { type Binding } from "../../tree/binding.js";
import { Reference, type Receiver } from "../../tree/expression.js";
import { absent } from "../../tree/literal.js";
import { OriginOf } from "../../tree/type.js";
import { runtimeWithin, runtimeWithinmut, runtimeWithintext } from "../../runtime/catalog.js";
import { applied, runtimeCall2 } from "../adapters/apply.js";
import { BindingRef, type ExpressionRef, sameNode } from "@core/bodies/structure";
import { type Signature, Ordinary, Invocation } from "@program/targets/control/bodies";
import { Deref, type Suspension, type Location, type Use } from "@program/targets/control/events";
import { Error, type uint32, type borrow, is, type mut } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { type ExpressionId } from "./expression.js";
import type { Frame } from "./frame.js";
import { type Held, heldAs, heldRead, heldSpan, heldChange, holding } from "./held.js";
import type { Reading } from "./source.js";
import type { TypeId } from "@types/rows/type-rows";
import { absence, onlyArm } from "../../layout/union.js";
import { needsFrame } from "../../selection/frames.js";
import { wholeResult } from "../types/typing.js";

export function returning(frame: Frame, id: ExpressionRef): boolean {
    const active = frame.returning;
    return active !== null && sameNode(active, id);
}

// A local that holds a loan projects from the input that its loan refers to.
// The result contract names that input. Several names need their own evidence.
function loanOwner(reading: Reading): BindingRef | null {
    const signature: borrow<Signature> = reading.body.signature;
    const origins = reading.program.types.binding(signature.result.origins);
    if (origins.count() !== 1) {
        throw new Error("A projection of a saved loan requires one selected result owner");
    }
    const origin = origins.at(0);
    const parameter = origin.parameter;
    const input = parameter === null ? signature.receiver : rowAt(signature.parameters, parameter);
    if (input === null || origin.carried) {
        return null;
    }
    requireAccess(reading, origin.access.mutable(), input);
    return input;
}

function requireAccess(reading: Reading, mutable: boolean, input: BindingRef): void {
    if (reading.body.signature.result.mode.mutable() && (!mutable || !reading.body.binding(input).mode.mutable())) {
        throw new Error("A mutable return requires exclusive access to its owner");
    }
}

// Only the exact input behind an interior projection can supply its result origin.
function interior(reading: Reading, place: Location | null, bytes: boolean): BindingRef | null {
    if (place === null || !is<BindingRef>(place.root)) {
        return null;
    }
    // StringSpan borrows the bytes field even when the String is itself the input.
    let projected = bytes;
    for (let index: uint32 = 0; index < rowCount(place.path); index += 1) {
        if (!is<Deref>(rowAt(place.path, index))) {
            projected = true;
        }
    }
    if (!projected) {
        return null;
    }
    const root = place.root;
    const signature: borrow<Signature> = reading.body.signature;
    const origins = reading.program.types.binding(signature.result.origins);
    for (let i: uint32 = 0; i < origins.count(); i += 1) {
        const origin = origins.at(i);
        const parameter = origin.parameter;
        const input = parameter === null ? signature.receiver : rowAt(signature.parameters, parameter);
        if (input !== null && input.owner.serial === root.owner.serial && input.position === root.position) {
            requireAccess(reading, origin.access.mutable(), input);
            return origin.carried ? null : input;
        }
    }
    // A local leads to the result through a loan that it holds, such as the text of a row in a local list.
    if (reading.body.binding(root).declaration !== null || is<Deref>(rowAt(place.path, 0))) {
        return loanOwner(reading);
    }
    throw new Error("Returned interior loan is not rooted at the selected result owner");
}

function staticAlternative(reading: Reading, frame: Frame, use: Use): boolean {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(use.expression).kind;
    if (is<Literal>(kind)) {
        return use.literalLoanEscapes;
    }
    if (is<Read>(kind) && !is<BindingRef>(kind.root)) {
        const row = reading.program.constant(kind.root);
        const home = frame.link.layout.bits.home(reading.program, row.value);
        return home.same(homeKept) || home.same(homeStatic);
    }
    return false;
}

function shorterOwner(reading: Reading): BindingRef | null {
    const signature: borrow<Signature> = reading.body.signature;
    const origins = reading.program.types.binding(signature.result.origins);
    for (let index: uint32 = 0; index < origins.count(); index += 1) {
        const row = origins.at(index);
        if (!row.carried && row.access.read()) {
            const parameter = row.parameter;
            return parameter === null ? signature.receiver : rowAt(signature.parameters, parameter);
        }
    }
    return null;
}

function returnOwner(reading: Reading, frame: Frame, result: Use, bytes: boolean): BindingRef | null {
    if (reading.body.signature.result.mode.read() && staticAlternative(reading, frame, result)) {
        return shorterOwner(reading);
    }
    const whole: borrow<Location | null> = result.wholeBacking;
    if (whole !== null && rowCount(whole.path) !== 0) {
        return interior(reading, whole, bytes);
    }
    if (rowCount(result.support) === 1) {
        const support = rowAt(result.support, 0);
        if (rowCount(support.part) === 0 && rowCount(support.backing.path) !== 0) {
            return interior(reading, support.backing, bytes);
        }
    }
    // A change can have whole-object support but project a particular list element.
    const location: borrow<Location | null> = result.place;
    if (location !== null) {
        return interior(reading, location, bytes);
    }
    return interior(reading, reading.body.expression(result.expression).place, bytes);
}

function changedProjection(frame: mut<Frame>, home: ExpressionId, given: ExpressionId): ExpressionId {
    const expression = frame.link.tree.expressions.at(home);
    const self = is<Receiver>(expression);
    let inputs = new IdList<Binding>();
    if (is<Reference>(expression)) {
        inputs.append(expression.binding);
    } else if (!self) {
        throw new Error("A changed projection requires a bound input or native receiver");
    }
    const run = frame.link.tree.bindings.run(inputs);
    const origin = frame.link.plain(new OriginOf(self, run, false));
    return applied(frame.link, runtimeWithinmut, origin, given);
}

export function returned(
    reading: Reading,
    frame: mut<Frame>,
    result: Use,
    given: ExpressionId,
    held: Held,
): ExpressionId {
    const output = reading.body.signature.result;
    const span = held.same(heldSpan);
    const bytes = span && !frame.link.tree.form(given).textSpan;
    const loan =
        (output.mode.read() && (held.same(heldRead) || span)) || (output.mode.mutable() && held.same(heldChange));
    const owner =
        loan && is<Ordinary>(reading.body.form) && !frame.link.inDevice()
            ? returnOwner(reading, frame, result, bytes)
            : null;
    if (owner === null) {
        return holding(frame.link, given, held);
    }
    const home = frame.home(owner);
    if (output.mode.mutable()) {
        return changedProjection(frame, home, given);
    }
    if (span) {
        const text = runtimeCall2(frame.link, runtimeWithintext, home, given);
        return frame.link.tree.asSpan(text);
    }
    return runtimeCall2(frame.link, runtimeWithin, home, given);
}

// An optional loan gets the origin of the result from its arm. Mojo converts the arm and `None` to the optional by itself.
export function returnedArm(
    reading: Reading,
    frame: mut<Frame>,
    result: Use,
    source: TypeId,
    given: ExpressionId,
): ExpressionId | null {
    const output = reading.body.signature.result;
    const arm = onlyArm(reading.program, output.type);
    if (
        arm === null ||
        output.mode.owned() ||
        frame.resultOrigin === null ||
        needsFrame(reading.body) ||
        wholeResult(frame.link, reading.body.number, output.type, output.mode)
    ) {
        return null;
    }
    if (absence(reading.program, source)) {
        return frame.link.tree.addExpression(absent);
    }
    if (!source.same(arm)) {
        return null;
    }
    const held = heldAs(frame.link, arm, output.mode);
    return returned(reading, frame, result, given, held);
}
