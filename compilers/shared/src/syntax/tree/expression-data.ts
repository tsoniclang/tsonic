import { Literal, integerLiteral, floatLiteral } from "../tokens/leaves.js";
import {
    AssignmentOperator,
    UnaryOperator,
    unaryAwait,
    unaryLogicalNot,
    BinaryOperator,
    binaryAdd,
    binarySubtract,
    binaryMultiply,
    binaryDivide,
    binaryRemainder,
    binaryBitAnd,
    binaryBitOr,
    binaryBitXor,
    binaryShiftLeft,
    binaryShiftRight,
    binaryShiftRightUnsigned,
    binaryPower,
} from "../tokens/operation-roles.js";
import { is, type uint32 } from "../../platform/core.js";
import type { Assignment } from "../nodes/statement.js";
import { write } from "../events/statement-data.js";
import type { Children } from "../events/events.js";
import {
    ArrayLiteral,
    Arrow,
    Binary,
    Call,
    Conditional,
    Construct,
    FieldValue,
    Index,
    RecordLiteral,
    Spread,
    Template,
    Unary,
    type Expression,
} from "../nodes/expression.js";
import {
    matches,
    ArrowHead,
    CallHead,
    openArray,
    openConstruct,
    openField,
    openIndex,
    openRecord,
    openSpread,
    openTemplate,
    type Operation,
} from "../grammar/precedence.js";

function literal(parts: Children, slot: uint32): boolean {
    const data = parts.data(slot);
    if (is<Literal>(data)) {
        return data.same(integerLiteral) || data.same(floatLiteral);
    }
    if (is<Binary>(data)) {
        return data.literalOnly;
    }
    if (is<Unary>(data)) {
        return data.literalOnly;
    }
    return false;
}

function arithmetic(operation: BinaryOperator): boolean {
    return (
        operation.same(binaryAdd) ||
        operation.same(binarySubtract) ||
        operation.same(binaryMultiply) ||
        operation.same(binaryDivide) ||
        operation.same(binaryRemainder) ||
        operation.same(binaryShiftLeft) ||
        operation.same(binaryShiftRight) ||
        operation.same(binaryBitAnd) ||
        operation.same(binaryBitOr) ||
        operation.same(binaryBitXor) ||
        operation.same(binaryShiftRightUnsigned) ||
        operation.same(binaryPower)
    );
}

export function fieldValue(parts: Children): FieldValue {
    return new FieldValue(parts.at(0), parts.at(1));
}

export function expression(operation: Operation, parts: Children): Expression | Assignment {
    if (is<AssignmentOperator>(operation)) {
        return write(parts, operation);
    }
    if (is<BinaryOperator>(operation)) {
        const constant = arithmetic(operation) && literal(parts, 0) && literal(parts, 1);
        return new Binary(operation, parts.at(0), parts.at(1), constant);
    }
    if (is<UnaryOperator>(operation)) {
        const constant = !operation.same(unaryLogicalNot) && !operation.same(unaryAwait) && literal(parts, 0);
        return new Unary(operation, parts.at(0), constant);
    }
    if (is<CallHead>(operation)) {
        const types = operation.types;
        return new Call(parts.at(0), types, parts.from(types === null ? 1 : 2));
    }
    if (is<ArrowHead>(operation)) {
        return new Arrow(operation.parameters, operation.annotation, parts.last(), operation.suspension);
    }
    if (matches(operation, openConstruct)) {
        return new Construct(parts.at(0), parts.from(1));
    }
    if (matches(operation, openArray)) {
        return new ArrayLiteral(parts.from(0));
    }
    if (matches(operation, openSpread)) {
        return new Spread(parts.at(0));
    }
    if (matches(operation, openRecord)) {
        return new RecordLiteral(parts.from(0));
    }
    if (matches(operation, openField)) {
        return fieldValue(parts);
    }
    if (matches(operation, openTemplate)) {
        return new Template(parts.from(0));
    }
    if (matches(operation, openIndex)) {
        return new Index(parts.at(0), parts.at(1));
    }
    return new Conditional(parts.at(0), parts.at(1), parts.at(2));
}
