import type { BindingRef } from "@core/bodies/structure";
import { emptyLiteral } from "./growth.js";
import { fieldChoice } from "../values/fields.js";
import { ArmValue, Literal, Projection, Cast, Construct, FunctionValue, Call } from "@core/bodies/expressions";
import type { ExpressionKind } from "@core/bodies/expressions";
import { samePoint } from "@core/bodies/structure";
import { is, Error } from "@platform/core";
import type { borrow, mut, uint32 } from "@platform/core";
import type { Invocation } from "@program/targets/control/bodies";
import { MoveValue, SelectOnly, CopyValue, Lend } from "@program/targets/control/events";
import type { Suspension, Use } from "@program/targets/control/events";
import { kindArray, kindList, kindUnion } from "@types/domains/domains";
import { complete } from "../cleanup/entries.js";
import {
    deliveredType,
    deliveredRead,
    readCarrier,
    borrowedUnionCall,
    copiedRead,
    loanBacking,
    originalRead,
    readsOriginal,
    savedOperand,
    observe,
    called,
    lentConstant,
} from "./places.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { movedOut, onward } from "../slots/moved.js";
import { typedInput } from "../values/union.js";
import { scalar } from "../../layout/union.js";

export const deliverOperand: uint32 = 0;
export const inspectOperand: uint32 = 1;
export const wholeOperand: uint32 = 2;

export function needed(value: ExpressionId | null): ExpressionId {
    if (value === null) {
        throw new Error("A value operand has no native value");
    }
    return value;
}

export function received(
    reading: Reading,
    frame: mut<Frame>,
    use: Use,
    value: ExpressionId,
    demand: uint32,
): ExpressionId {
    const node = reading.body.expression(use.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = node.kind;
    const consumes =
        demand !== inspectOperand && use.mode.owned() && !is<SelectOnly>(use.access) && !is<Lend>(use.access);
    if (frame.grown.count() !== 0) {
        complete(reading, frame, use.observe);
        if (use.convert !== null) {
            complete(reading, frame, use.convert);
        }
        return value;
    }
    if (is<Construct<Use>>(kind) && use.save !== null && use.save.position === kind.receiver.position) {
        const form = reading.program.types.kind(node.type);
        if (form.same(kindList) || form.same(kindArray)) {
            complete(reading, frame, use.observe);
            if (use.convert !== null) {
                complete(reading, frame, use.convert);
            }
            return consumes && !emptyLiteral(frame, kind, use) ? movedOut(frame.link, node.type, value) : value;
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
            ? originalRead(reading, frame, use, observed, demand === wholeOperand)
            : loanBacking(reading, frame, use, observed);
    }
    if (saved !== null) {
        const storage = reading.body.binding(saved);
        const fixed = lentConstant(reading, frame, use, saved);
        const borrowConstant = fixed && demand !== wholeOperand;
        const widens = storage.mode.owned() && !borrowConstant;
        // A wider constructor takes the payload, even when the call only borrows its backing.
        let payload = observed;
        if (widens && selects(use)) {
            const view = reading.program.types.kind(node.type).same(kindUnion) && readCarrier(reading, frame, use);
            payload =
                fixed || view || borrowedUnionCall(reading, use)
                    ? copiedRead(reading, frame, node.type, observed, view)
                    : onward(frame.link, node.type, observed);
        }
        if (borrowConstant) {
            result = typedInput(frame, node.type, storage.type, false, observed);
            frame.bind(saved, result);
            frame.useView(saved, true);
        } else {
            const received = widens ? typedInput(frame, node.type, storage.type, true, payload) : observed;
            result = savedOperand(reading, frame, use, saved, received);
        }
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

// The operand names a place, and nothing has left it yet.
export function selects(use: Use): boolean {
    return is<SelectOnly>(use.access) || is<Lend>(use.access);
}

// A narrower read keeps the same arm numbers. A tag test never needs the other fields.
export function sameTag(reading: Reading, frame: Frame, use: Use, cast: Cast<Use>): boolean {
    return (
        use.save === null &&
        selects(use) &&
        cast.delivery === null &&
        cast.numeric === null &&
        cast.value.mode.read() &&
        fieldChoice(frame.link, reading.body.expression(use.expression).type) &&
        fieldChoice(frame.link, deliveredType(reading, cast.value))
    );
}

export function initialOperand(
    reading: Reading,
    frame: mut<Frame>,
    id: BindingRef,
    use: Use,
    source: ExpressionId,
): ExpressionId {
    const value = received(reading, frame, use, source, deliverOperand);
    const local = reading.body.binding(id);
    if (local.lendInitial && local.mode.owned() && is<Lend>(use.access) && use.mode.read()) {
        const read = deliveredRead(reading, frame, use);
        return copiedRead(reading, frame, deliveredType(reading, use), value, read);
    }
    return value;
}
