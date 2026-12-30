import { domainBFloat16, domainFloat16, domainInt128, domainUInt128 } from "@names/declarations/standard";
import { signedInteger } from "@types/domains/numbers";
import {
    opAdd,
    opSubtract,
    opMultiply,
    opBitAnd,
    opBitOr,
    opBitXor,
    opDivide,
    opRemainder,
    opPower,
    opShiftLeft,
    opShiftRight,
    opShiftRightUnsigned,
    opPositive,
    opNegate,
    opComplement,
} from "@syntax/tokens/operators";
import { convertTruncateOrFault, conversionRule, floating } from "@types/domains/domains";
import { Binary, Cast as NativeCast, Child, Negated, NumericCall } from "../../tree/expression.js";
import { NumericMethod } from "../../tree/operator.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Scalar, Negate, Cast } from "@core/bodies/expressions";
import type { NumericOperation } from "@types/domains/operators";
import type { Use } from "@program/targets/control/events";

export function binaryNumber(
    frame: mut<Frame>,
    source: Source,
    node: Scalar<Use>,
    left: uint32,
    right: uint32 | null,
): uint32 {
    return operation(frame, node.operation, left, right);
}

export function unaryNumber(frame: mut<Frame>, source: Source, node: Negate<Use>, value: uint32): uint32 {
    return frame.add(new Negated(new Child(value)));
}

export function conversion(frame: mut<Frame>, source: Source, node: Cast<Use>, value: uint32): uint32 {
    const row = node.numeric;
    if (row === null) {
        throw new Error("Expected a numeric conversion");
    }
    const type = frame.type;
    const truncate = conversionRule(row.from, row.to).same(convertTruncateOrFault);
    let cast = new NativeCast(type, "", new Child(value), truncate);
    if (
        (type.small() || type.keyword === "float" || type.keyword === "double") &&
        (row.from.same(domainInt128) || row.from.same(domainUInt128))
    ) {
        cast.via = row.from.same(domainInt128) ? "global::System.Int128" : "global::System.UInt128";
    } else if (type.small()) {
        cast.via = floating(row.from) ? "double" : signedInteger(row.from) ? "long" : "ulong";
    } else if (row.from.same(domainBFloat16) || row.from.same(domainFloat16)) {
        cast.via = "double";
    }
    return frame.add(move(cast));
}

export function operation(frame: mut<Frame>, row: NumericOperation, left: uint32, right: uint32 | null): uint32 {
    const type = frame.type;
    if (right === null) {
        const op = row.operator;
        if (!op.same(opPositive) && !op.same(opNegate) && !op.same(opComplement)) {
            throw new Error("Unknown unary numeric operation");
        }
        const symbol = op.same(opPositive) ? "+" : op.same(opNegate) ? "-" : "\u007e";
        return frame.add(new NativeCast(type, symbol, new Child(left), false));
    }
    const op = arithmetic(row);
    if (op !== null) {
        return frame.add(new Binary(new Child(left), op, new Child(right), type));
    }
    const method = numericMethod(row);
    if (method === null) {
        throw new Error("Unknown binary numeric operation");
    }
    return frame.add(new NumericCall(method, type, new Child(left), new Child(right)));
}
function arithmetic(row: NumericOperation): string | null {
    const op = row.operator;
    if (op.same(opAdd)) {
        return "+";
    }
    if (op.same(opSubtract)) {
        return "-";
    }
    if (op.same(opMultiply)) {
        return "*";
    }
    if (op.same(opBitAnd)) {
        return "&";
    }
    if (op.same(opBitOr)) {
        return "|";
    }
    if (op.same(opBitXor)) {
        return "^";
    }
    if (floating(row.domain)) {
        if (op.same(opDivide)) {
            return "/";
        }
        if (op.same(opRemainder)) {
            return "%";
        }
    }
    return null;
}

function numericMethod(row: NumericOperation): NumericMethod | null {
    const op = row.operator;
    if (op.same(opPower)) {
        return new NumericMethod(floating(row.domain) ? "Pow" : "Power");
    }
    if (op.same(opDivide)) {
        return new NumericMethod("Divide");
    }
    if (op.same(opRemainder)) {
        return new NumericMethod("Remainder");
    }
    if (op.same(opShiftLeft)) {
        return new NumericMethod("Left");
    }
    if (op.same(opShiftRight)) {
        return new NumericMethod("Right");
    }
    if (op.same(opShiftRightUnsigned)) {
        return new NumericMethod("RightLogical");
    }
    return null;
}
