import type { TypeRow } from "../types/type-rows.js";
import type { ImplicitlyCopyable } from "../platform/core.js";
import { conversionRule, type ConversionRule } from "../types/domains.js";
import type { ArithmeticPolicy, CompareSubject, NumericOperation, Relation } from "../types/operators.js";
import type { NumericDomain } from "../names/standard.js";
import type { NumericOperator } from "../syntax/operators.js";
import type { Operand, PlaceId } from "./place.js";
import type { Run } from "./run.js";
import type { SlotId } from "./slot.js";

// The count of a shift is a uint32. Every other pair of operands has the domain of the result.
export class Arithmetic implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly operator: NumericOperator;
    readonly domain: NumericDomain;
    readonly policy: ArithmeticPolicy;
    readonly left: Operand;
    readonly right: Operand;

    constructor(result: SlotId, operation: NumericOperation, left: Operand, right: Operand) {
        this.result = result;
        this.operator = operation.operator;
        this.domain = operation.domain;
        this.policy = operation.policy;
        this.left = left;
        this.right = right;
    }
}

export class Unary implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly operator: NumericOperator;
    readonly domain: NumericDomain;
    readonly policy: ArithmeticPolicy;
    readonly operand: Operand;

    constructor(result: SlotId, operation: NumericOperation, operand: Operand) {
        this.result = result;
        this.operator = operation.operator;
        this.domain = operation.domain;
        this.policy = operation.policy;
        this.operand = operand;
    }
}

export class Compare implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly relation: Relation;
    readonly subject: CompareSubject;
    readonly left: Operand;
    readonly right: Operand;

    constructor(result: SlotId, relation: Relation, subject: CompareSubject, left: Operand, right: Operand) {
        this.result = result;
        this.relation = relation;
        this.subject = subject;
        this.left = left;
        this.right = right;
    }
}

export class Not implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly operand: Operand;

    constructor(result: SlotId, operand: Operand) {
        this.result = result;
        this.operand = operand;
    }
}

export class Convert implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly from: NumericDomain;
    readonly to: NumericDomain;
    readonly rule: ConversionRule;
    readonly policy: ArithmeticPolicy;
    readonly operand: Operand;

    constructor(result: SlotId, from: NumericDomain, to: NumericDomain, policy: ArithmeticPolicy, operand: Operand) {
        this.result = result;
        this.from = from;
        this.to = to;
        this.rule = conversionRule(from, to);
        this.policy = policy;
        this.operand = operand;
    }
}

// Control continues only if the index is below the length.
export class Bound implements ImplicitlyCopyable {
    readonly index: Operand;
    readonly length: Operand;

    constructor(index: Operand, length: Operand) {
        this.index = index;
        this.length = length;
    }
}

// Is one of these arms of the union active?
export class Test implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly place: PlaceId;
    readonly arms: Run<TypeRow>;

    constructor(result: SlotId, place: PlaceId, arms: Run<TypeRow>) {
        this.result = result;
        this.place = place;
        this.arms = arms;
    }
}

export type Compute = Arithmetic | Unary | Compare | Not | Convert | Bound | Test;
