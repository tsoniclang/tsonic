/** [lld]
 * Data and work: Arithmetic policy, scalar faults and selected numeric and comparison descriptors, and the operator
 *   behind an order
 * Excludes: syntax lookup
 */

import { design } from "../../design.js";
import { type NumericOperator } from "../../syntax/tokens/operators.js";
import type { WrappingOperator } from "../../names/declarations/core.js";
import { type NumericDomain } from "../../names/declarations/standard.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";

import type { EvaluationFault, ArithmeticPolicy as ArithmeticName } from "../../platform/vocabulary.js";

class Fault implements ImplicitlyCopyable {
    readonly label: EvaluationFault;
    readonly text: string;

    constructor(label: EvaluationFault, text: string) {
        this.label = label;
        this.text = text;
    }
}

export type { Fault };

export const faultZeroDivisor = new Fault("ZeroDivisor", "Division by zero");
export const faultShiftRange = new Fault("ShiftRange", "The shift count is out of range");
export const faultConversionRange = new Fault("ConversionRange", "The value does not fit the type");
export const faultBounds = new Fault("Bounds", "The index is out of range");
export const faultOrder = new Fault("Order", "The end is before the start");
export const faultThrow = new Fault("Throw", "");

class ArithmeticPolicy implements ImplicitlyCopyable {
    readonly label: ArithmeticName;

    constructor(label: ArithmeticName) {
        this.label = label;
    }
    same(other: ArithmeticPolicy): boolean {
        design();
    }
}

export type { ArithmeticPolicy };
/** [lld] A delayed integer fit uses Exact. It must not wrap like an explicit integer cast. */
export const modeExact = new ArithmeticPolicy("Exact");
/** [lld] The selected target supplies ordinary integer overflow behavior. */
export const modeTarget = new ArithmeticPolicy("Target");
export const modeWrapping = new ArithmeticPolicy("Wrapping");
export const modeIEEE = new ArithmeticPolicy("IEEE");

/** [lld]
 * For ordinary integer Add, Subtract, Multiply, Negate and Power select Target. Preserve
 * Wrapping for integer Divide, Remainder and ShiftLeft, Exact for the other integer operations
 * and IEEE for floats. IntegerModulo conversions keep their independent Wrapping policy.
 */
export function policy(operator: NumericOperator, domain: NumericDomain): ArithmeticPolicy {
    design();
}

/** [lld] A uint32 bitwise intersection is no larger than either operand. A known mask below a fixed extent proves the bound regardless of the other operand. */
export function maskedIndex(
    operator: NumericOperator,
    domain: NumericDomain,
    left: uint32 | null,
    right: uint32 | null,
    size: uint32,
): boolean {
    design();
}

/** [lld] A checked primitive implementation of a binary requirement. Keep the selected
 * numeric policy or text joining, with no invented method id. */
export class StringJoin implements ImplicitlyCopyable {}
export type PrimitiveWitness = NumericOperation | StringJoin;

export class NumericOperation implements ImplicitlyCopyable {
    readonly operator: NumericOperator;
    readonly domain: NumericDomain;
    readonly policy: ArithmeticPolicy;

    constructor(operator: NumericOperator, domain: NumericDomain, policy: ArithmeticPolicy) {
        design();
    }

    /** [lld] Ordinary syntax, including an update or a closed integer operator bound, uses policy. */
    static select(operator: NumericOperator, domain: NumericDomain): NumericOperation {
        design();
    }

    /** [lld] Use the declaration's operator and Wrapping. Only an integer domain is admissible. */
    static wrapping(declaration: WrappingOperator, domain: NumericDomain): NumericOperation {
        design();
    }
}

/** [lld]
 * Classify the potential fault before operand refinement. Integer division and remainder
 * can fail with ZeroDivisor and integer shifts with ShiftRange. Other operations have no
 * arithmetic fault. The built-in check owns whether a known operand rules out that fault.
 * A null domain asks for the possible fault after an open operation has
 * already proved at least one legal domain can fail. Floating domains alone
 * cannot give that proof.
 */
export function arithmeticFault(operator: NumericOperator, domain: NumericDomain | null): Fault | null {
    design();
}

export function platformPower(operator: NumericOperator, domain: NumericDomain): boolean {
    design();
}

export class NumericConversion implements ImplicitlyCopyable {
    readonly from: NumericDomain;
    readonly to: NumericDomain;
    readonly policy: ArithmeticPolicy;

    constructor(from: NumericDomain, to: NumericDomain, policy: ArithmeticPolicy) {
        design();
    }
}

export function convertingTo(from: NumericDomain, to: NumericDomain): NumericConversion {
    design();
}

class Relation implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Relation): boolean {
        design();
    }
}

class PlainSubject implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: PlainSubject): boolean {
        design();
    }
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
export const compareIdentity = new PlainSubject("identity");
export const compareExternal = new PlainSubject("external value");

export type CompareSubject = NumericDomain | PlainSubject;

export function orderOf(relation: Relation): NumericOperator {
    design();
}
