import type { Id } from "@base/identity/id";
import { Call, type ExpressionKind, Literal, Read } from "@core/bodies/expressions";
import { BindingRef, type ExpressionRef, sameNode } from "@core/bodies/structure";
import { MachineTarget } from "@core/operations/machine";
import type { ExternalKey, InstanceKey } from "@core/storage/key";
import { CallSignature } from "@core/storage/signature";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import { type Invocation, Ordinary, type Signature, type Target } from "@program/targets/control/bodies";
import {
    type Component,
    Deref,
    FieldPath,
    type Location,
    type Suspension,
    type Use,
} from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import { homeKept, homeStatic } from "../../layout/constant.js";
import { loanForm, loanMaybe, loanUnion, loanView, loanWide } from "../../layout/loan.js";
import { absence, onlyArm } from "../../layout/union.js";
import { needsFrame } from "../../selection/frames.js";
import { intrinsicRebind } from "../../tree/intrinsic.js";
import { absent } from "../../tree/literal.js";
import type { Type } from "../../tree/type.js";
import { grant } from "../expressions/origins.js";
import { boundContent, wholeResult } from "../types/typing.js";
import type { ExpressionId } from "./expression.js";
import type { Frame } from "./frame.js";
import { type Held, heldChange, heldOf, heldSpan, heldValue, holding, rebound } from "./held.js";
import type { Reading } from "./source.js";

export function returning(frame: Frame, id: ExpressionRef): boolean {
    const active = frame.returning;
    return active !== null && sameNode(active, id);
}

function requireAccess(reading: Reading, mutable: boolean, input: BindingRef): void {
    if (reading.body.signature.result.mode.mutable() && (!mutable || !reading.body.binding(input).mode.mutable())) {
        throw new Error("A mutable return requires exclusive access to its owner");
    }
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

// Whether the path leads through fields of the value itself, or through one loan that the origin of the result names.
function direct(path: List<Component>, carried: boolean): boolean {
    let loans: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(path); i += 1) {
        const step = rowAt(path, i);
        if (is<Deref>(step)) {
            loans += 1;
        } else if (!is<FieldPath>(step)) {
            return false;
        }
    }
    return carried ? loans === 1 : loans === 0;
}

// Whether the place is an input that the result names, or a field inside it.
function suppliesResult(reading: Reading, place: Location, whole: boolean): boolean {
    const root = place.root;
    if (!is<BindingRef>(root)) {
        return false;
    }
    const signature: borrow<Signature> = reading.body.signature;
    const origins = reading.program.types.binding(signature.result.origins);
    for (let i: uint32 = 0; i < origins.count(); i += 1) {
        const origin = origins.at(i);
        const parameter = origin.parameter;
        const input = parameter === null ? signature.receiver : rowAt(signature.parameters, parameter);
        if (input === null || input.owner.serial !== root.owner.serial || input.position !== root.position) {
            continue;
        }
        requireAccess(reading, origin.access.mutable(), input);
        if (origin.carried && origins.count() !== 1) {
            return false;
        }
        return whole ? rowCount(place.path) === 0 : direct(place.path, origin.carried);
    }
    return false;
}

// The author of a native function does not name the owner of its result.
function nativeCall(reading: Reading, use: Use): boolean {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(use.expression).kind;
    if (!is<Call<Use, Invocation>>(kind)) {
        return false;
    }
    const target: borrow<Target> = kind.target.target;
    return is<Id<ExternalKey>>(target) || is<MachineTarget>(target);
}

// Whether the owners that the result of a call names are inputs of this function, or fields of them unless a whole one is needed.
function exactOwners(reading: Reading, call: Call<Use, Invocation>, whole: boolean): boolean {
    const signature = call.target.signature;
    if (!is<CallSignature>(signature)) {
        return false;
    }
    const origins = reading.program.types.binding(signature.origins);
    const receiver: borrow<Use | null> = call.receiver;
    for (let i: uint32 = 0; i < origins.count(); i += 1) {
        const position = origins.at(i).parameter;
        const owner: borrow<Use | null> = position === null ? receiver : rowAt(call.inputs, position);
        if (owner === null || origins.at(i).carried) {
            return false;
        }
        const place: borrow<Location | null> = reading.body.place(owner);
        if (place === null || !suppliesResult(reading, place, whole)) {
            return false;
        }
    }
    return true;
}

// Whether the loan already has the origin of the result, or the one of a field of its owner, which Mojo converts.
// Mojo converts no optional, so that one needs the same origin.
function exactLoan(reading: Reading, use: Use, whole: boolean): boolean {
    if (nativeCall(reading, use)) {
        return false;
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(use.expression).kind;
    if (is<Call<Use, Invocation>>(kind)) {
        return exactOwners(reading, kind, whole);
    }
    const count = rowCount(use.support);
    for (let i: uint32 = 0; i < count; i += 1) {
        const support = rowAt(use.support, i);
        if (rowCount(support.part) !== 0 || !suppliesResult(reading, support.backing, whole)) {
            return false;
        }
    }
    const place: borrow<Location | null> = reading.body.place(use);
    if (place !== null) {
        return suppliesResult(reading, place, whole);
    }
    return count !== 0;
}

// The result type of the declaration. Null where the body is written for one application.
export function resultSource(frame: Frame): TypeId | null {
    const key = frame.body.id;
    return frame.link.variables !== null && is<Id<InstanceKey>>(key)
        ? frame.link.names.families.source.result(key)
        : null;
}

export function returned(
    reading: Reading,
    frame: mut<Frame>,
    result: Use,
    given: ExpressionId,
    held: Held,
): ExpressionId {
    const output = reading.body.signature.result;
    const origin = frame.resultOrigin;
    if (origin === null || output.mode.owned() || !is<Ordinary>(reading.body.form) || frame.link.inDevice()) {
        return holding(frame.link, given, held);
    }
    if (held.same(heldValue)) {
        return returnedWhole(reading, frame, result, origin, given);
    }
    if (held.parameter !== null) {
        return grant(frame.link, origin, given, held);
    }
    // Mojo converts a pointer to the origin of its owner, but not the one inside an optional.
    const whole = loanForm(reading.program, output.type, output.mode.mutable()).same(loanMaybe);
    const loan = (output.mode.read() && !held.same(heldChange)) || (output.mode.mutable() && held.same(heldChange));
    // A StringSpan borrows the bytes field of a String, also of an input.
    const bytes = held.same(heldSpan) && !frame.link.tree.form(given).textSpan;
    if (!loan || (!bytes && !staticAlternative(reading, frame, result) && exactLoan(reading, result, whole))) {
        return holding(frame.link, given, held);
    }
    return grant(frame.link, origin, given, held);
}

// An optional loan or a view of elements.
function returnedWhole(
    reading: Reading,
    frame: mut<Frame>,
    result: Use,
    origin: Id<Type>,
    given: ExpressionId,
): ExpressionId {
    const output = reading.body.signature.result;
    const form = loanForm(reading.program, output.type, output.mode.mutable());
    const union = form.same(loanUnion) || form.same(loanWide);
    if (!union && !form.same(loanMaybe) && !form.same(loanView)) {
        return given;
    }
    // A view that is made here has the origins of the alternatives.
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(result.expression).kind;
    if ((!union || is<Call<Use, Invocation>>(kind)) && exactLoan(reading, result, true)) {
        return given;
    }
    const declared = resultSource(frame);
    const type = boundContent(frame.link, declared, output.type, output.mode, origin);
    return rebound(frame.link, intrinsicRebind, type, given);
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
    const declared = resultSource(frame);
    const inside = declared === null ? null : onlyArm(reading.program, declared);
    const held = heldOf(frame.link, inside, arm, output.mode);
    return returned(reading, frame, result, given, held);
}
