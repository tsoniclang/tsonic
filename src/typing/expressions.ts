import type { Id } from "../base/id.js";
import type { DeclarationId } from "../names/declaration.js";
import type { NumericDomain } from "../names/standard.js";
import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { ArithmeticPolicy, CompareSubject, NumericOperation, Relation } from "../types/operators.js";
import type { PassingMode, TypeId } from "../types/type-rows.js";
import type { Scalar } from "../types/value.js";
import type { LocalId } from "./locals.js";

export type ExpressionId = Id<TypedExpression>;

export class Read implements ImplicitlyCopyable {
    readonly local: LocalId;

    constructor(local: LocalId) { this.local = local; }
}

// The object being initialized lives in the result slot, outside the list of inputs.
export class Building implements ImplicitlyCopyable {}

export class Rights implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly content: PassingMode;
    readonly writable: boolean;
    readonly movable: boolean;

    constructor(site: NodeId, content: PassingMode, writable: boolean, movable: boolean) {
        this.site = site;
        this.content = content;
        this.writable = writable;
        this.movable = movable;
    }

    project(site: NodeId, content: PassingMode, frozen: boolean): Rights {
        const writable = this.writable && !frozen && !content.read();
        return new Rights(site, content, writable, writable && this.movable && content.owned());
    }
}

export class Projection implements ImplicitlyCopyable {
    readonly base: ExpressionId;
    readonly field: DeclarationId;
    readonly position: uint32;
    readonly rights: Rights;

    constructor(base: ExpressionId, field: DeclarationId, position: uint32, rights: Rights) {
        this.base = base;
        this.field = field;
        this.position = position;
        this.rights = rights;
    }
}

export class Transfer implements ImplicitlyCopyable {
    readonly operand: ExpressionId;
    readonly moving: boolean;

    constructor(operand: ExpressionId, moving: boolean) {
        this.operand = operand;
        this.moving = moving;
    }
}

export class DefaultObject implements ImplicitlyCopyable {
    readonly owner: DeclarationId;

    constructor(owner: DeclarationId) { this.owner = owner; }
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

export type Meaning = Scalar | string | Read | Building | Projection | DefaultObject | Transfer
    | DirectCall | Conversion | UnaryCalculation | Calculation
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
