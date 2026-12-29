/** [lld]
 * Data and work: Operand edges for unary, binary, conditional, member, index, call, construction, array literal,
 *   spread, record literal, field value, template and arrow
 * Excludes: selected operations
 */

import { design } from "../../design.js";
import { UnaryOperator, BinaryOperator } from "../tokens/operation-roles.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { Child, Siblings } from "./children.js";
import type { FunctionModifier } from "../tokens/modifier.js";

export class Unary implements ImplicitlyCopyable {
    readonly operator: UnaryOperator;
    readonly operand: Child;
    readonly literalOnly: boolean;

    constructor(operator: UnaryOperator, operand: Child, literalOnly: boolean) {
        design();
    }
}

export class Binary implements ImplicitlyCopyable {
    readonly operator: BinaryOperator;
    readonly left: Child;
    readonly right: Child;
    readonly literalOnly: boolean;

    constructor(operator: BinaryOperator, left: Child, right: Child, literalOnly: boolean) {
        design();
    }
}

export class Conditional implements ImplicitlyCopyable {
    readonly test: Child;
    readonly consequent: Child;
    readonly alternative: Child;

    constructor(test: Child, consequent: Child, alternative: Child) {
        design();
    }
}

export class Member implements ImplicitlyCopyable {
    readonly receiver: Child;
    readonly name: Child;

    constructor(receiver: Child, name: Child) {
        design();
    }
}

export class Index implements ImplicitlyCopyable {
    readonly receiver: Child;
    readonly index: Child;

    constructor(receiver: Child, index: Child) {
        design();
    }
}

export class Call implements ImplicitlyCopyable {
    readonly callee: Child;
    readonly typeArguments: Child | null;
    readonly inputs: Siblings;

    constructor(callee: Child, typeArguments: Child | null, inputs: Siblings) {
        design();
    }
}

export class Construct implements ImplicitlyCopyable {
    readonly target: Child;
    readonly inputs: Siblings;

    constructor(target: Child, inputs: Siblings) {
        design();
    }
}

export class ArrayLiteral implements ImplicitlyCopyable {
    readonly elements: Siblings;

    constructor(elements: Siblings) {
        design();
    }
}

export class Spread implements ImplicitlyCopyable {
    readonly operand: Child;

    constructor(operand: Child) {
        design();
    }
}

export class RecordLiteral implements ImplicitlyCopyable {
    readonly fields: Siblings;

    constructor(fields: Siblings) {
        design();
    }
}

export class FieldValue implements ImplicitlyCopyable {
    readonly name: Child;
    readonly value: Child;

    constructor(name: Child, value: Child) {
        design();
    }
}

export class Template implements ImplicitlyCopyable {
    readonly parts: Siblings;

    constructor(parts: Siblings) {
        design();
    }
}

export class Arrow implements ImplicitlyCopyable {
    readonly parameters: Siblings;
    readonly annotation: Child | null;
    readonly body: Child;
    readonly suspension: FunctionModifier | null;

    constructor(parameters: Siblings, annotation: Child | null, body: Child, suspension: FunctionModifier | null) {
        design();
    }
}

export type Expression =
    | Unary
    | Binary
    | Conditional
    | Member
    | Index
    | Call
    | Construct
    | ArrayLiteral
    | Spread
    | RecordLiteral
    | FieldValue
    | Template
    | Arrow;
