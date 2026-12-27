import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import { conversionRule, type ConversionRule } from "../../types/domains/domains.js";
import type { ArithmeticPolicy, CompareSubject, NumericConversion, NumericOperation, Relation } from "../../types/domains/operators.js";
import type { OpenOperation } from "../../types/builtins/open-numbers.js";
import type { NumericDomain } from "../../names/declarations/standard.js";
import type { NumericOperator } from "../../syntax/tokens/operators.js";
import type { Operand, PlaceId } from "../storage/place.js";
import type { Run } from "../storage/run.js";
import type { SlotId } from "../storage/slot.js";

// `fails` says whether the operation can fail with what is known about its operands. The decision is in types/builtins/faults.
// Shift counts and integer exponents are uint32. Other operands have the domain of the result.
export class Arithmetic implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly operator: NumericOperator;
    readonly domain: NumericDomain;
    readonly policy: ArithmeticPolicy;
    readonly left: Operand;
    readonly right: Operand;
    readonly fails: boolean;

    constructor(result: SlotId, operation: NumericOperation, left: Operand, right: Operand, fails: boolean) {
        this.result = result;
        this.operator = operation.operator;
        this.domain = operation.domain;
        this.policy = operation.policy;
        this.left = left;
        this.right = right;
        this.fails = fails;
    }
}

export class Unary implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly operator: NumericOperator;
    readonly domain: NumericDomain;
    readonly policy: ArithmeticPolicy;
    readonly operand: Operand;
    readonly fails: boolean;

    constructor(result: SlotId, operation: NumericOperation, operand: Operand, fails: boolean) {
        this.result = result;
        this.operator = operation.operator;
        this.domain = operation.domain;
        this.policy = operation.policy;
        this.operand = operand;
        this.fails = fails;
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
    readonly fails: boolean;

    constructor(result: SlotId, conversion: NumericConversion, operand: Operand, fails: boolean) {
        this.result = result;
        this.from = conversion.from;
        this.to = conversion.to;
        this.rule = conversionRule(conversion.from, conversion.to);
        this.policy = conversion.policy;
        this.operand = operand;
        this.fails = fails;
    }
}

// An operation whose numeric type is a type parameter. Only a template has it. An instance has the operation of its closed type
// instead. `right` is null for one operand.
export class OpenCompute implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly operation: OpenOperation;
    readonly left: Operand;
    readonly right: Operand | null;
    readonly fails: boolean;

    constructor(result: SlotId, operation: OpenOperation, left: Operand, right: Operand | null, fails: boolean) {
        this.result = result;
        this.operation = operation;
        this.left = left;
        this.right = right;
        this.fails = fails;
    }
}

class Comparison implements ImplicitlyCopyable {
    private readonly inclusive: boolean;

    constructor(inclusive: boolean) { this.inclusive = inclusive; }

    same(other: Comparison): boolean { return this.inclusive === other.inclusive; }
    permits(index: uint32, length: uint32): boolean { return this.inclusive ? index <= length : index < length; }
}

export type { Comparison };
export const below = new Comparison(false);
export const through = new Comparison(true);

// An acknowledged range is a precondition. It is never a proof.
export class Bound implements ImplicitlyCopyable {
    readonly index: Operand;
    readonly length: Operand;
    readonly comparison: Comparison;

    readonly fails: boolean;

    readonly acknowledged: boolean;

    constructor(index: Operand, length: Operand, comparison: Comparison, fails: boolean, acknowledged: boolean) {
        this.acknowledged = acknowledged;
        this.fails = fails;
        this.index = index;
        this.length = length;
        this.comparison = comparison;
    }

    check(test: boolean): boolean { return this.fails && (test || !this.acknowledged); }
}

// Is one of these arms of the union active? With a `shape`, which only a template has, an arm that depends on a type parameter
// also counts if it has all fields of that record type.
export class Test implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly place: PlaceId;
    readonly arms: Run<TypeRow>;
    readonly shape: TypeId | null;
    // What the checker knows of the type in the place. Only verify reads it.
    readonly view: TypeId;

    constructor(result: SlotId, place: PlaceId, arms: Run<TypeRow>, shape: TypeId | null, view: TypeId) {
        this.shape = shape;
        this.view = view;
        this.result = result;
        this.place = place;
        this.arms = arms;
    }
}

// Searches a map or a set. The result is the entry, or none.
export class Find implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly map: PlaceId;
    readonly key: Operand;
    // It fails if there is none.
    readonly fails: boolean;
    // A missing entry becomes `null`, so an instance is refused if a value can be `null` itself.
    readonly misses: boolean;

    constructor(result: SlotId, map: PlaceId, key: Operand, fails: boolean, misses: boolean) {
        this.result = result;
        this.map = map;
        this.key = key;
        this.fails = fails;
        this.misses = misses;
    }
}

export type Compute = Arithmetic | Unary | Compare | Not | Convert | OpenCompute | Bound | Test | Find;
