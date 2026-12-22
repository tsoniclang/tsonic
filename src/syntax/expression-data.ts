import { Literal, integerLiteral, floatLiteral } from "./leaves.js";
import { arrowParameterRole, sequenceTypeArguments } from "./declaration-roles.js";
import { UnaryOperator, unaryAwait, unaryLogicalNot, BinaryOperator, binaryAdd, binarySubtract,
    binaryMultiply, binaryDivide, binaryRemainder, binaryBitAnd, binaryBitOr, binaryBitXor, binaryShiftLeft,
    binaryShiftRight } from "./operation-roles.js";
import { is, type uint32 } from "../platform/core.js";
import { Siblings } from "./children.js";
import { Parameter } from "./declaration.js";
import type { Children } from "./events.js";
import { Arrow, Binary, Call, Conditional, Construct, Index, Member, Unary, type Expression } from "./expression.js";
import { matches, openArrow, openCall, openConstruct, openIndex, type Operation } from "./precedence.js";
import { TypeSequence } from "./type-syntax.js";

function input(parts: Children, slot: uint32): boolean {
    const data = parts.data(slot);
    return is<Parameter>(data) && data.role.same(arrowParameterRole);
}

function arrow(parts: Children): Arrow {
    const explicit = parts.count > 1 && !input(parts, parts.count - 2);
    const count = parts.count - (explicit ? 2 : 1);
    return new Arrow(new Siblings(0, count), explicit ? parts.at(count) : null, parts.last());
}

function call(parts: Children): Call {
    const second = parts.data(1);
    const types = is<TypeSequence>(second) && second.role.same(sequenceTypeArguments) ? parts.at(1) : null;
    return new Call(parts.at(0), types, parts.from(types === null ? 1 : 2));
}

function literal(parts: Children, slot: uint32): boolean {
    const data = parts.data(slot);
    if (is<Literal>(data)) return data.same(integerLiteral) || data.same(floatLiteral);
    if (is<Binary>(data)) return data.literalOnly;
    if (is<Unary>(data)) return data.literalOnly;
    return false;
}

function arithmetic(operation: BinaryOperator): boolean {
    return operation.same(binaryAdd) || operation.same(binarySubtract) || operation.same(binaryMultiply)
        || operation.same(binaryDivide) || operation.same(binaryRemainder) || operation.same(binaryShiftLeft)
        || operation.same(binaryShiftRight) || operation.same(binaryBitAnd) || operation.same(binaryBitOr)
        || operation.same(binaryBitXor);
}

export function member(parts: Children): Member { return new Member(parts.at(0), parts.at(1)); }

export function expression(operation: Operation, parts: Children): Expression {
    if (is<BinaryOperator>(operation)) {
        const constant = arithmetic(operation) && literal(parts, 0) && literal(parts, 1);
        return new Binary(operation, parts.at(0), parts.at(1), constant);
    }
    if (is<UnaryOperator>(operation)) {
        const constant = !operation.same(unaryLogicalNot) && !operation.same(unaryAwait) && literal(parts, 0);
        return new Unary(operation, parts.at(0), constant);
    }
    if (matches(operation, openCall)) return call(parts);
    if (matches(operation, openConstruct)) return new Construct(parts.at(0), parts.from(1));
    if (matches(operation, openIndex)) return new Index(parts.at(0), parts.at(1));
    if (matches(operation, openArrow)) return arrow(parts);
    return new Conditional(parts.at(0), parts.at(1), parts.at(2));
}
