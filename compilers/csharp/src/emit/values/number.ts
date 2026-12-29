import type { Shapes } from "../../layout/size.js";
import { domainBFloat16, domainFloat16, domainInt128, domainUInt128 } from "@names/declarations/standard";
import { signedInteger } from "@types/domains/numbers";
import type { Body } from "@core/bodies/body";
import { Arithmetic, Convert, Unary } from "@core/operations/compute";
import type { Program } from "@program/rows/program";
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
import { convertTruncateOrFault, floating } from "@types/domains/domains";
import { plainType } from "../../layout/shape.js";
import { Binary, Cast, Literal, NumericCall, type Operand } from "../../tree/expression.js";
import { NumericMethod } from "../../tree/operator.js";
import { Assign } from "../../tree/statement.js";
import { operand } from "../slots/operand.js";

function arithmetic(row: Arithmetic): string | null {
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

function numericMethod(row: Arithmetic): NumericMethod | null {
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

// The CLR traps on signed minimum divided by -1 even in unchecked code.
// Test the bits in the selected width, including narrow promoted operands.
function ordinaryDivision(row: Arithmetic, divisor: Operand): boolean {
    if (!row.operator.same(opDivide) && !row.operator.same(opRemainder)) {
        return false;
    }
    if (floating(row.domain) || !is<Literal>(divisor)) {
        return false;
    }
    const bits = divisor.bits;
    if ((bits.word0 | bits.word1 | bits.word2 | bits.word3) === 0) {
        return false;
    }
    if (!signedInteger(row.domain)) {
        return true;
    }
    const name = divisor.type.keyword;
    if (name === "sbyte") {
        return (bits.word3 & 255) !== 255;
    }
    if (name === "short") {
        return (bits.word3 & 65535) !== 65535;
    }
    if (bits.word3 !== 4294967295) {
        return true;
    }
    if (name === "long") {
        return bits.word2 !== 4294967295;
    }
    return divisor.type.wideInteger() && (bits.word0 & bits.word1 & bits.word2) !== 4294967295;
}

export function binaryNumber(shapes: Shapes, rows: Body, row: Arithmetic): Assign | null {
    const program: borrow<Program> = shapes.program;
    const left = operand(shapes, rows, row.left);
    const right = operand(shapes, rows, row.right);
    const type = plainType(program.types.kind(rows.slot(row.result).type));
    if (left === null || right === null || type === null) {
        return null;
    }
    const direct = ordinaryDivision(row, right);
    const op = direct ? (row.operator.same(opDivide) ? "/" : "%") : arithmetic(row);
    if (op !== null) {
        return new Assign(row.result.position, new Binary(move(left), op, move(right), type));
    }
    const method = numericMethod(row);
    if (method === null) {
        return null;
    }
    return new Assign(row.result.position, new NumericCall(method, type, move(left), move(right)));
}

export function unaryNumber(shapes: Shapes, rows: Body, row: Unary): Assign | null {
    const program: borrow<Program> = shapes.program;
    const value = operand(shapes, rows, row.operand);
    const type = plainType(program.types.kind(rows.slot(row.result).type));
    if (type === null || value === null) {
        return null;
    }
    const op = row.operator;
    if (!op.same(opPositive) && !op.same(opNegate) && !op.same(opComplement)) {
        return null;
    }
    const symbol = op.same(opPositive) ? "+" : op.same(opNegate) ? "-" : "~";
    return new Assign(row.result.position, new Cast(type, symbol, move(value), false));
}

export function conversion(shapes: Shapes, rows: Body, row: Convert): Assign | null {
    const program: borrow<Program> = shapes.program;
    const value = operand(shapes, rows, row.operand);
    const type = plainType(program.types.kind(rows.slot(row.result).type));
    if (type === null || value === null) {
        return null;
    }
    const truncate = row.rule.same(convertTruncateOrFault);
    let cast = new Cast(type, "", move(value), truncate);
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
    return new Assign(row.result.position, move(cast));
}
