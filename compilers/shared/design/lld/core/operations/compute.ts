/** [lld]
 * Arithmetic and Unary retain the operator, domain and policy from one NumericOperation.
 * The fails bit only describes a language fault. A target overflow never adds an error edge.
 * Owns: Scalar, membership and bound operations, including symbolic computation in a template
 * Excludes: scalar rules in types
 * A Test carries its unresolved condition only in a template. Closing produces
 * an ordinary partition of the input arms. Preserve the observation if the
 * condition is constant. A closed Test carries no predicate.
 */

import { design } from "../../design.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import { type ConversionRule } from "../../types/domains/domains.js";
import type {
    ArithmeticPolicy,
    CompareSubject,
    NumericConversion,
    NumericOperation,
    Relation,
} from "../../types/domains/operators.js";
import type { OpenOperation } from "../../types/builtins/open-numbers.js";
import type { NumericDomain } from "../../names/declarations/standard.js";
import type { NumericOperator } from "../../syntax/tokens/operators.js";
import type { Operand, PlaceId } from "../storage/place.js";
import type { Run, BodyPool } from "../storage/run.js";
import type { SlotId } from "../storage/slot.js";

export class Arithmetic implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly operator: NumericOperator;
    readonly domain: NumericDomain;
    readonly policy: ArithmeticPolicy;
    readonly left: Operand;
    readonly right: Operand;
    readonly fails: boolean;

    constructor(result: SlotId, operation: NumericOperation, left: Operand, right: Operand, fails: boolean) {
        design();
    }
}

export class Unary implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly operator: NumericOperator;
    readonly domain: NumericDomain;
    readonly policy: ArithmeticPolicy;
    readonly operand: Operand;

    constructor(result: SlotId, operation: NumericOperation, operand: Operand) {
        design();
    }
}

export class Compare implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly relation: Relation;
    readonly subject: CompareSubject;
    readonly left: Operand;
    readonly right: Operand;

    constructor(result: SlotId, relation: Relation, subject: CompareSubject, left: Operand, right: Operand) {
        design();
    }
}

export class Not implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly operand: Operand;

    constructor(result: SlotId, operand: Operand) {
        design();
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
        design();
    }
}

export class OpenCompute implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly operation: OpenOperation;
    readonly left: Operand;
    readonly right: Operand | null;
    readonly fails: boolean;

    constructor(result: SlotId, operation: OpenOperation, left: Operand, right: Operand | null, fails: boolean) {
        design();
    }
}

class Comparison implements ImplicitlyCopyable {
    private readonly inclusive: boolean;

    constructor(inclusive: boolean) {
        this.inclusive = inclusive;
    }

    same(other: Comparison): boolean {
        design();
    }
    permits(index: uint32, length: uint32): boolean {
        design();
    }
}

export type { Comparison };
export const below = new Comparison(false);
export const through = new Comparison(true);

export class Bound implements ImplicitlyCopyable {
    readonly index: Operand;
    readonly length: Operand;
    readonly comparison: Comparison;

    readonly fails: boolean;

    readonly acknowledged: boolean;

    constructor(index: Operand, length: Operand, comparison: Comparison, fails: boolean, acknowledged: boolean) {
        design();
    }

    check(test: boolean): boolean {
        design();
    }
}

export class Test implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly place: PlaceId;
    readonly arms: Run<TypeRow, BodyPool>;
    readonly predicate: TypeId | null;
    readonly view: TypeId;

    constructor(result: SlotId, place: PlaceId, arms: Run<TypeRow, BodyPool>, predicate: TypeId | null, view: TypeId) {
        design();
    }
}

export type Compute = Arithmetic | Unary | Compare | Not | Convert | OpenCompute | Bound | Test;
