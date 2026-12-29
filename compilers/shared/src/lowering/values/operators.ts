import { Convert as ConvertPhase, Observe as ObservePhase } from "../../core/bodies/structure.js";
import { Arithmetic, Compare, Convert, Not, OpenCompute, Unary } from "../../core/operations/compute.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import type { Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { Error, is, type mut } from "../../platform/core.js";
import {
    Calculation,
    Comparison,
    Conversion,
    Negation,
    OpenCalculation,
    type TypedExpression,
    UnaryCalculation,
} from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";
import { operand } from "./values.js";

export function unary(frame: mut<Frame>, row: TypedExpression, value: Taken | null): SlotId | null {
    if (value === null) {
        return null;
    }
    const origin = new Origin(row.node, roleWritten);
    const input = operand(frame, value);
    const result = frame.temporary(row.type);
    const op = row.meaning;
    if (is<UnaryCalculation>(op)) {
        frame.emit(origin, new Unary(result, op.operation, input), new ObservePhase());
    } else if (is<Conversion>(op)) {
        frame.emit(origin, new Convert(result, op.operation, input, op.fails), new ConvertPhase());
    } else if (is<OpenCalculation>(op)) {
        frame.emit(origin, new OpenCompute(result, op.operation, input, null, op.fails), new ObservePhase());
    } else if (is<Negation>(op)) {
        frame.emit(origin, new Not(result, input), new ObservePhase());
    } else {
        throw new Error("Expected unary operation");
    }
    return result;
}

export function binary(
    frame: mut<Frame>,
    row: TypedExpression,
    left: Taken | null,
    right: Taken | null,
): SlotId | null {
    if (left === null || right === null) {
        return null;
    }
    const origin = new Origin(row.node, roleWritten);
    const first = operand(frame, left);
    const second = operand(frame, right);
    const result = frame.temporary(row.type);
    const op = row.meaning;
    if (is<Calculation>(op)) {
        frame.emit(origin, new Arithmetic(result, op.operation, first, second, op.fails), new ObservePhase());
    } else if (is<OpenCalculation>(op)) {
        frame.emit(origin, new OpenCompute(result, op.operation, first, second, op.fails), new ObservePhase());
    } else if (is<Comparison>(op)) {
        frame.emit(origin, new Compare(result, op.relation, op.subject, first, second), new ObservePhase());
    } else {
        throw new Error("Expected binary operation");
    }
    return result;
}
