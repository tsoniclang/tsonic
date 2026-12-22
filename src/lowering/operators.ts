import { Arithmetic, Compare, Convert, Not, Unary } from "../core/compute.js";
import { Origin, roleWritten } from "../core/origin.js";
import type { Taken } from "../core/place.js";
import type { SlotId } from "../core/slot.js";
import { Error, is, type mut } from "../platform/core.js";
import { arithmeticFails, conversionFails, unaryFails } from "../types/faults.js";
import { NumericConversion } from "../types/operators.js";
import { Calculation, Comparison, Conversion, Negation, type TypedExpression, UnaryCalculation } from "../typing/expressions.js";
import type { Frame } from "./frame.js";
import { operand } from "./values.js";

export function unary(frame: mut<Frame>, row: TypedExpression, value: Taken | null): SlotId | null {
    if (value === null) return null;
    const origin = new Origin(row.node, roleWritten);
    const input = operand(frame, value);
    const result = frame.temporary(row.type);
    const op = row.meaning;
    if (is<UnaryCalculation>(op)) frame.emit(origin, new Unary(result, op.operation, input, unaryFails(op.operation, null)));
    else if (is<Conversion>(op)) {
        const conversion = new NumericConversion(op.from, op.to, op.policy);
        frame.emit(origin, new Convert(result, conversion, input, conversionFails(conversion, null)));
    }
    else if (is<Negation>(op)) frame.emit(origin, new Not(result, input));
    else throw new Error("Expected unary operation");
    return result;
}

export function binary(frame: mut<Frame>, row: TypedExpression, left: Taken | null, right: Taken | null): SlotId | null {
    if (left === null || right === null) return null;
    const origin = new Origin(row.node, roleWritten);
    const first = operand(frame, left);
    const second = operand(frame, right);
    const result = frame.temporary(row.type);
    const op = row.meaning;
    if (is<Calculation>(op)) {
        frame.emit(origin, new Arithmetic(result, op.operation, first, second,
            arithmeticFails(op.operation, null, null)));
    }
    else if (is<Comparison>(op)) frame.emit(origin, new Compare(result, op.relation, op.subject, first, second));
    else throw new Error("Expected binary operation");
    return result;
}
