import { expressionType } from "../types/declared.js";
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
import {
    Binary,
    Syntax,
    Cast as NativeCast,
    type Expression,
    Literal,
    Reference,
    Child,
    Negated,
    NumericCall,
} from "../../tree/expression.js";
import { NumericMethod } from "../../tree/operator.js";
import { clrHandle, storedHandle } from "../../layout/class.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Scalar, Negate, Cast, Compare } from "@core/bodies/expressions";
import {
    modeWrapping,
    type NumericOperation,
    relationEqual,
    relationNotEqual,
    relationLess,
    relationGreater,
    relationLessEqual,
    type PlainSubject,
    compareText,
    compareIdentity,
} from "@types/domains/operators";
import type { Use } from "@program/targets/control/events";

export function comparison(frame: mut<Frame>, source: Source, node: Compare<Use>, left: uint32, right: uint32): uint32 {
    const relation = node.relation;
    const own = expressionType(source.layout.shapes, frame.scopes, source.body, node.left.expression);
    if (own.variable) {
        const prefix = relation.same(relationEqual) ? "" : "!";
        return frame.add(new Syntax([`${prefix}default(${own.itemRelease}).Same(`, ", ", ")"], [left, right]));
    }
    const op = relation.same(relationEqual)
        ? "=="
        : relation.same(relationNotEqual)
          ? "!="
          : relation.same(relationLess)
            ? "<"
            : relation.same(relationGreater)
              ? ">"
              : relation.same(relationLessEqual)
                ? "<="
                : ">=";
    let value = new Binary(new Child(left), op, new Child(right), null, false);
    const subject = node.subject;
    if (is<PlainSubject>(subject)) {
        value.text = subject.same(compareText);
        if (subject.same(compareIdentity)) {
            const id = source.body.expression(node.left.expression).type;
            if (storedHandle(source.program, id) || clrHandle(source.program, id)) {
                const prefix = relation.same(relationEqual) ? "" : "!";
                return frame.add(
                    new Syntax([`${prefix}global::System.Object.ReferenceEquals(`, ", ", ")"], [left, right]),
                );
            }
            value.pointerIdentity = true;
        }
    } else {
        value.floating = floating(subject);
    }
    return frame.add(move(value));
}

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

// An unchecked context also reaches expressions in arguments. End it at
// a value already read, a literal, or a modular operation with isolated inputs.
function isolate(frame: Frame, index: uint32): boolean {
    const value: borrow<Expression> = frame.routine.expressions[index];
    if (is<Binary>(value)) {
        return !value.modular;
    }
    if (is<NativeCast>(value)) {
        return !value.modular;
    }
    return !is<Reference | Literal>(value);
}

export function conversion(frame: mut<Frame>, source: Source, node: Cast<Use>, value: uint32): uint32 {
    const row = node.numeric;
    if (row === null) {
        throw new Error("Expected a numeric conversion");
    }
    const type = frame.type;
    const truncate = conversionRule(row.from, row.to).same(convertTruncateOrFault);
    const modular = row.policy.same(modeWrapping);
    const operand = modular && isolate(frame, value) ? frame.keep(value) : value;
    let cast = new NativeCast(type, "", new Child(operand), truncate, modular);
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
    const modular = row.policy.same(modeWrapping);
    if (right === null) {
        const op = row.operator;
        if (!op.same(opPositive) && !op.same(opNegate) && !op.same(opComplement)) {
            throw new Error("Unknown unary numeric operation");
        }
        const symbol = op.same(opPositive) ? "+" : op.same(opNegate) ? "-" : "\u007e";
        const operand = modular && isolate(frame, left) ? frame.keep(left) : left;
        return frame.add(new NativeCast(type, symbol, new Child(operand), false, modular));
    }
    const op = arithmetic(row);
    if (op !== null) {
        if (modular) {
            const keepRight = isolate(frame, right);
            const first = keepRight || isolate(frame, left) ? frame.keep(left) : left;
            const second = keepRight ? frame.keep(right) : right;
            return frame.add(new Binary(new Child(first), op, new Child(second), type, true));
        }
        return frame.add(new Binary(new Child(left), op, new Child(right), type, false));
    }
    if ((row.operator.same(opDivide) || row.operator.same(opRemainder)) && plainDivisor(frame, row, right)) {
        const sign = row.operator.same(opDivide) ? "/" : "%";
        return frame.add(new Binary(new Child(left), sign, new Child(right), type, false));
    }
    const method = numericMethod(row);
    if (method === null) {
        throw new Error("Unknown binary numeric operation");
    }
    return frame.add(new NumericCall(method, type, new Child(left), new Child(right)));
}

// Only zero and the least value by minus one can fail. The test takes a few more literals for minus one.
function plainDivisor(frame: Frame, row: NumericOperation, right: uint32): boolean {
    const value: borrow<Expression> = frame.routine.expressions[right];
    if (!is<Literal>(value)) {
        return false;
    }
    const bits = value.bits;
    if (!signedInteger(row.domain)) {
        return bits.word0 !== 0 || bits.word1 !== 0 || bits.word2 !== 0 || bits.word3 !== 0;
    }
    return bits.word3 !== 0 && bits.word3 !== 255 && bits.word3 !== 65535 && bits.word3 !== 4294967295;
}

export function arithmetic(row: NumericOperation): string | null {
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
        return new NumericMethod(
            floating(row.domain) ? "Pow" : row.policy.same(modeWrapping) ? "WrappingPower" : "Power",
        );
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
