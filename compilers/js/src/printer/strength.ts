import { is, type uint32 } from "@platform/core";
import {
    Anonymous,
    ArrayBuild,
    Arrow,
    Assign,
    Binary,
    Choice,
    Create,
    Element,
    Invoke,
    Member,
    ObjectBuild,
    Reference,
    Sequence,
    Spread,
    Unary,
    YieldValue,
    type Expression,
} from "../tree/expression.js";
import { type Intrinsic } from "../tree/intrinsic.js";
import {
    FloatLiteral,
    IntegerLiteral,
    type PatternLiteral,
    TextLiteral,
    TruthLiteral,
    WideLiteral,
    type Keyword,
} from "../tree/literal.js";
import { operatorCoalesce, operatorPower } from "../tree/operator.js";
import {
    accessStrength,
    assignmentStrength,
    bitOrStrength,
    choiceStrength,
    primaryStrength,
    sequenceStrength,
    unaryStrength,
} from "../tree/precedence.js";
import { floatStrength, integerStrength, wideStrength } from "./numbers.js";

export function strength(row: Expression): uint32 {
    if (is<Binary>(row)) {
        return row.operator.strength;
    }
    if (is<Member>(row) || is<Element>(row) || is<Invoke>(row)) {
        return accessStrength;
    }
    if (is<IntegerLiteral>(row)) {
        return integerStrength(row);
    }
    if (is<WideLiteral>(row)) {
        return wideStrength(row);
    }
    if (is<FloatLiteral>(row)) {
        return floatStrength(row);
    }
    if (is<Unary>(row)) {
        return unaryStrength;
    }
    if (is<Choice>(row)) {
        return choiceStrength;
    }
    if (is<Assign>(row) || is<Arrow>(row) || is<YieldValue>(row) || is<Spread>(row)) {
        return assignmentStrength;
    }
    if (is<Sequence>(row)) {
        return sequenceStrength;
    }
    if (is<Keyword>(row)) {
        return row.strength;
    }
    return whole(row);
}

function whole(
    _row:
        | Reference
        | Intrinsic
        | TextLiteral
        | TruthLiteral
        | PatternLiteral
        | Create
        | ArrayBuild
        | ObjectBuild
        | Anonymous,
): uint32 {
    return primaryStrength;
}

// JavaScript refuses `a || b ?? c` without parentheses on either side.
export function leftStrength(parent: Binary, child: Expression): uint32 {
    if (parent.operator.same(operatorPower)) {
        return accessStrength;
    }
    if (parent.operator.same(operatorCoalesce) && !(is<Binary>(child) && child.operator.same(operatorCoalesce))) {
        return bitOrStrength;
    }
    return parent.operator.strength;
}

export function rightStrength(parent: Binary): uint32 {
    if (parent.operator.same(operatorPower)) {
        return parent.operator.strength;
    }
    if (parent.operator.same(operatorCoalesce)) {
        return bitOrStrength;
    }
    return parent.operator.strength + 1;
}

// A number directly before a dot would take the dot for its fraction.
export function objectStrength(child: Expression): uint32 {
    if (is<IntegerLiteral>(child) || is<FloatLiteral>(child)) {
        return primaryStrength + 1;
    }
    return accessStrength;
}
