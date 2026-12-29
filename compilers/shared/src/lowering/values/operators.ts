import { Convert as ConvertPhase, Observe as ObservePhase } from "../../core/bodies/structure.js";
import { Arithmetic, Compare, Convert, Not, OpenCompute, Unary } from "../../core/operations/compute.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import type { Taken } from "../../core/storage/place.js";
import { Viewed } from "../places/transfers.js";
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

export function unary(frame: mut<Frame>, row: TypedExpression, value: Taken | null): Viewed | null {
    if (value === null) {
        return null;
    }
    const origin = new Origin(row.node, roleWritten);
    const input = operand(frame, value);
    const result = frame.temporary(row.type);
    const op = row.meaning;
    const at = frame.builder.point(is<Conversion>(op) ? new ConvertPhase() : new ObservePhase());
    if (is<UnaryCalculation>(op)) {
        frame.emitAt(origin, new Unary(result, op.operation, input), at);
    } else if (is<Conversion>(op)) {
        frame.emitAt(origin, new Convert(result, op.operation, input, op.fails), at);
    } else if (is<OpenCalculation>(op)) {
        frame.emitAt(origin, new OpenCompute(result, op.operation, input, null, op.fails), at);
    } else if (is<Negation>(op)) {
        frame.emitAt(origin, new Not(result, input), at);
    } else {
        throw new Error("Expected unary operation");
    }
    return new Viewed(result, at);
}

export function binary(
    frame: mut<Frame>,
    row: TypedExpression,
    left: Taken | null,
    right: Taken | null,
): Viewed | null {
    if (left === null || right === null) {
        return null;
    }
    const origin = new Origin(row.node, roleWritten);
    const first = operand(frame, left);
    const second = operand(frame, right);
    const result = frame.temporary(row.type);
    const op = row.meaning;
    const at = frame.builder.point(new ObservePhase());
    if (is<Calculation>(op)) {
        frame.emitAt(origin, new Arithmetic(result, op.operation, first, second, op.fails), at);
    } else if (is<OpenCalculation>(op)) {
        frame.emitAt(origin, new OpenCompute(result, op.operation, first, second, op.fails), at);
    } else if (is<Comparison>(op)) {
        frame.emitAt(origin, new Compare(result, op.relation, op.subject, first, second), at);
    } else {
        throw new Error("Expected binary operation");
    }
    return new Viewed(result, at);
}
