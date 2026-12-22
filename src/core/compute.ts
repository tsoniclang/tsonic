import type { TypeDomain } from "../base/ids.js";
import type { ImplicitlyCopyable } from "../platform/core.js";
import type { ConversionRule } from "../model/core.js";
import type { ArithmeticPolicy } from "../model/operators.js";
import type { NumericDomain } from "../model/type-kinds.js";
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

    constructor(result: SlotId, operator: NumericOperator, domain: NumericDomain, policy: ArithmeticPolicy,
        left: Operand, right: Operand) {
        this.result = result;
        this.operator = operator;
        this.domain = domain;
        this.policy = policy;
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

    constructor(result: SlotId, operator: NumericOperator, domain: NumericDomain, policy: ArithmeticPolicy,
        operand: Operand) {
        this.result = result;
        this.operator = operator;
        this.domain = domain;
        this.policy = policy;
        this.operand = operand;
    }
}

class Relation implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: Relation): boolean { return this.label === other.label; }
}

class PlainSubject implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: PlainSubject): boolean { return this.label === other.label; }
}

export type { PlainSubject, Relation };

export const relationEqual = new Relation("equal");
export const relationNotEqual = new Relation("not equal");
export const relationLess = new Relation("less");
export const relationLessEqual = new Relation("less or equal");
export const relationGreater = new Relation("greater");
export const relationGreaterEqual = new Relation("greater or equal");

export const compareTruth = new PlainSubject("truth");
export const compareText = new PlainSubject("text");
export const compareIndex = new PlainSubject("index");
// Two loans of the same object.
export const compareIdentity = new PlainSubject("identity");

export type CompareSubject = NumericDomain | PlainSubject;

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

    constructor(result: SlotId, from: NumericDomain, to: NumericDomain, rule: ConversionRule,
        policy: ArithmeticPolicy, operand: Operand) {
        this.result = result;
        this.from = from;
        this.to = to;
        this.rule = rule;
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
    readonly arms: Run<TypeDomain>;

    constructor(result: SlotId, place: PlaceId, arms: Run<TypeDomain>) {
        this.result = result;
        this.place = place;
        this.arms = arms;
    }
}

export type Compute = Arithmetic | Unary | Compare | Not | Convert | Bound | Test;
