import { is, type uint32 } from "@platform/core";
import {
    Binary,
    ByteRange,
    Choice,
    type Expression,
    Invoke,
    type ListLiteral,
    Load,
    Member,
    Subscript,
    Named,
    type Receiver,
    type Reference,
    type Specialize,
    Take,
    type TypeValue,
    Unary,
} from "../tree/expression.js";
import type { Intrinsic } from "../tree/intrinsic.js";
import {
    type AbsentLiteral,
    FloatLiteral,
    IntegerLiteral,
    type TextLiteral,
    type TruthLiteral,
} from "../tree/literal.js";
import {
    accessStrength,
    choiceStrength,
    powerStrength,
    primaryStrength,
    relationStrength,
} from "../tree/precedence.js";
import { floatStrength, integerStrength } from "./numbers.js";

export function strength(row: Expression): uint32 {
    if (is<Binary>(row)) {
        return row.operator.strength;
    }
    if (is<Unary>(row)) {
        return row.operator.strength;
    }
    if (is<Invoke>(row)) {
        return accessStrength;
    }
    if (is<Take | Member | Subscript | ByteRange | Load>(row)) {
        return accessStrength;
    }
    if (is<Named>(row)) {
        return choiceStrength;
    }
    if (is<IntegerLiteral>(row)) {
        return integerStrength(row);
    }
    if (is<FloatLiteral>(row)) {
        return floatStrength(row);
    }
    if (is<Choice>(row)) {
        return choiceStrength;
    }
    return whole(row);
}

function whole(
    _row:
        | Reference
        | Receiver
        | Specialize
        | TypeValue
        | Intrinsic
        | TextLiteral
        | TruthLiteral
        | AbsentLiteral
        | ListLiteral,
): uint32 {
    return primaryStrength;
}

// `a < b < c` compares twice in Mojo, and `a ** b ** c` begins on the right. So each of them has parentheses inside another one.
export function leftStrength(parent: Binary): uint32 {
    const own = parent.operator.strength;
    return own === relationStrength || own === powerStrength ? own + 1 : own;
}

export function rightStrength(parent: Binary): uint32 {
    return parent.operator.strength + 1;
}
