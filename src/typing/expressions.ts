import type { Id } from "../base/id.js";
import type { DeclarationId } from "../names/declaration.js";
import type { NumericDomain } from "../names/standard.js";
import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { ArithmeticPolicy, CompareSubject, NumericOperation, Relation } from "../types/operators.js";
import type { TypeId } from "../types/type-rows.js";
import type { Scalar } from "../types/value.js";
import type { LocalId } from "./locals.js";

export type ExpressionId = Id<TypedExpression>;

export class Read implements ImplicitlyCopyable {
    readonly local: LocalId;

    constructor(local: LocalId) { this.local = local; }
}

export class DirectCall implements ImplicitlyCopyable {
    readonly target: DeclarationId;
    readonly first: uint32;
    readonly count: uint32;

    constructor(target: DeclarationId, first: uint32, count: uint32) {
        this.target = target;
        this.first = first;
        this.count = count;
    }
}

export class Conversion implements ImplicitlyCopyable {
    readonly from: NumericDomain;
    readonly to: NumericDomain;
    readonly policy: ArithmeticPolicy;
    readonly operand: ExpressionId;

    constructor(from: NumericDomain, to: NumericDomain, policy: ArithmeticPolicy, operand: ExpressionId) {
        this.from = from;
        this.to = to;
        this.policy = policy;
        this.operand = operand;
    }
}

export class UnaryCalculation implements ImplicitlyCopyable {
    readonly operation: NumericOperation;
    readonly operand: ExpressionId;

    constructor(operation: NumericOperation, operand: ExpressionId) {
        this.operation = operation;
        this.operand = operand;
    }
}

export class Calculation implements ImplicitlyCopyable {
    readonly operation: NumericOperation;
    readonly left: ExpressionId;
    readonly right: ExpressionId;

    constructor(operation: NumericOperation, left: ExpressionId, right: ExpressionId) {
        this.operation = operation;
        this.left = left;
        this.right = right;
    }
}

export class Comparison implements ImplicitlyCopyable {
    readonly relation: Relation;
    readonly subject: CompareSubject;
    readonly left: ExpressionId;
    readonly right: ExpressionId;

    constructor(relation: Relation, subject: CompareSubject, left: ExpressionId, right: ExpressionId) {
        this.relation = relation;
        this.subject = subject;
        this.left = left;
        this.right = right;
    }
}

export class Negation implements ImplicitlyCopyable {
    readonly operand: ExpressionId;

    constructor(operand: ExpressionId) { this.operand = operand; }
}

// The left value either decides the result immediately or demands the right value.
export class ShortCircuit implements ImplicitlyCopyable {
    readonly decisive: boolean;
    readonly left: ExpressionId;
    readonly right: ExpressionId;

    constructor(decisive: boolean, left: ExpressionId, right: ExpressionId) {
        this.decisive = decisive;
        this.left = left;
        this.right = right;
    }
}

export class Choice implements ImplicitlyCopyable {
    readonly test: ExpressionId;
    readonly yes: ExpressionId;
    readonly no: ExpressionId;

    constructor(test: ExpressionId, yes: ExpressionId, no: ExpressionId) {
        this.test = test;
        this.yes = yes;
        this.no = no;
    }
}

export class Faulty implements ImplicitlyCopyable {
    constructor() {}
}

export type Meaning = Scalar | string | Read | DirectCall | Conversion | UnaryCalculation | Calculation
    | Comparison | Negation | ShortCircuit | Choice | Faulty;

export class TypedExpression implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly type: TypeId;
    readonly meaning: Meaning;

    constructor(node: NodeId, type: TypeId, meaning: Meaning) {
        this.node = node;
        this.type = type;
        this.meaning = meaning;
    }
}
