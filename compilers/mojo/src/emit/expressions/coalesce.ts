import { ExpressionId } from "../frame/expression.js";
import { Reading } from "../frame/source.js";
import { Frame } from "../frame/frame.js";
import { onlyArm } from "../../layout/union.js";
import { armOut } from "../values/arm.js";
import { InputType, widen } from "../values/union.js";
import { armPlace } from "../values/unions.js";
import { UnionBase } from "../values/unions.js";
import { plainType } from "../../layout/shape.js";
import { copiedRead } from "./places.js";
import { loanForm } from "../../layout/loan.js";
import { loanValue } from "../../layout/loan.js";
import { copyLoan } from "../values/arm.js";
import { dispatched } from "../../layout/union.js";
import { valueType } from "../types/typing.js";
import { typeValue } from "../frame/expression.js";
import { invoke1 } from "../frame/expression.js";
import { method0 } from "../frame/expression.js";
import { followed } from "../slots/moved.js";
import { movedOut } from "../slots/moved.js";
// The left side of `??` where it is present.
import type { Coalesce } from "@core/bodies/expressions";
import type { ImplicitlyCopyable, mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";

// How the left side comes: as a loan, as a value that moves, or in a home that gives it out once.
export class LeftValue implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly read: boolean;
    readonly transfer: boolean;
    readonly kept: boolean;

    constructor(value: ExpressionId, read: boolean, transfer: boolean, kept: boolean) {
        this.value = value;
        this.read = read;
        this.transfer = transfer;
        this.kept = kept;
    }
}

// The value of the left side in the type of the whole expression or of its only arm.
export function presentLeft(
    reading: Reading,
    frame: mut<Frame>,
    node: Coalesce<Use>,
    target: TypeId,
    left: LeftValue,
): ExpressionId {
    const type = reading.body.expression(node.left.expression).type;
    const payload = onlyArm(reading.program, type);
    const narrowed = payload !== null && !target.same(type);
    const copies = reading.body.expression(node.fallback.expression).reachable && node.fallback.mode.owned();
    if (left.transfer) {
        const moved = leftMoved(frame, node, type, left);
        if (payload !== null && narrowed) {
            return armOut(frame.link, type, payload, moved);
        }
        return target.same(type) ? moved : widen(frame, type, new InputType(target, null), true, moved);
    }
    if (payload !== null && narrowed) {
        const inner = armPlace(frame.link, new UnionBase(type, left.value, left.read), payload);
        return copies && !plainType(reading.program, payload)
            ? copiedRead(reading, frame, payload, inner, false)
            : inner;
    }
    if (!target.same(type)) {
        const inner = widen(frame, type, new InputType(target, null), false, left.value);
        const lent = loanForm(reading.program, target, false);
        return copies && !lent.same(loanValue) ? copyLoan(frame, target, lent, inner) : inner;
    }
    if (!copies) {
        return left.value;
    }
    if (payload === null || dispatched(reading.program.types.kind(payload))) {
        return copiedRead(reading, frame, type, left.value, left.read);
    }
    // Optional[String](String(name.value()))
    const arm = armPlace(frame.link, new UnionBase(type, left.value, left.read), payload);
    const copy = copiedRead(reading, frame, payload, arm, false);
    const form = valueType(frame.link, type);
    const make = typeValue(frame.link.tree, form);
    return invoke1(frame.link.tree, make, copy);
}

function leftMoved(frame: mut<Frame>, node: Coalesce<Use>, type: TypeId, left: LeftValue): ExpressionId {
    const source = node.left.save;
    if (left.kept && source !== null) {
        const home = frame.home(source);
        return method0(frame.link.tree, home, "take");
    }
    return followed(frame.link.tree, left.value) ? movedOut(frame.link, type, left.value) : left.value;
}
