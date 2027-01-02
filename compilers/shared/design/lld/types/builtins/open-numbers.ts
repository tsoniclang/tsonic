import type { Fault } from "../domains/operators.js";
/** [lld]
 * For a conversion, form denotes the destination type and type denotes the operand's type.
 * Only conversions supply a destination domain to close. An open literal stores the direct
 * encoding from its digits for every possible input domain. With no integer encoding a
 * conversion to an integer takes its operand from the default floating domain.
 * Data and work: `ScalarSet` orders the numeric, boolean, text and character domains of a bound. `OpenNumber` keeps the
 *   bits for each numeric member. `OpenOperation` records an operation on a type parameter and its closed form.
 * Excludes: Forming the set from a declaration and the rules of typing
 * ScalarSet is a transient operation domain. It has no parameter identity and does not check a bound.
 * Keep exact members including boolean, string and char, applying numeric restrictions only at a numeric
 * operation.
 */

import { design } from "../../design.js";
import type { WrappingOperator } from "../../names/declarations/core.js";
import { NumericDomain, numericTypes } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { NumericOperator } from "../../syntax/tokens/operators.js";
import { Kind } from "../domains/domains.js";
import type { Literal } from "../domains/literals.js";
import { NumericConversion, NumericOperation, Relation } from "../domains/operators.js";
import type { TypeId } from "../rows/type-rows.js";
import { Scalar } from "../domains/value.js";

export const scalarCount: uint32 = numericTypes + 3;

export function scalarKind(position: uint32): Kind {
    design();
}

export class ScalarSet implements ImplicitlyCopyable {
    readonly bits: uint32;

    constructor(bits: uint32) {
        this.bits = bits;
    }

    static of(domain: NumericDomain): ScalarSet {
        design();
    }

    static member(kind: Kind): ScalarSet | null {
        design();
    }

    numeric(): boolean {
        design();
    }
    // [lld] Every member is a number or a string. Independent of the catalog order.
    /** [lld] The primitive binary operator rule shared by overload selection and declaration ranges. */
    supplies(operator: NumericOperator): boolean {
        design();
    }
    numericOrText(): boolean {
        design();
    }
    withMembers(other: ScalarSet): ScalarSet {
        design();
    }
    joined(domain: NumericDomain): ScalarSet {
        design();
    }
    at(position: uint32): boolean {
        design();
    }
    has(domain: NumericDomain): boolean {
        design();
    }
    contains(other: ScalarSet): boolean {
        design();
    }
    same(other: ScalarSet): boolean {
        design();
    }
    several(): boolean {
        design();
    }

    first(integer: boolean): NumericDomain | null {
        design();
    }
}

export const noScalars = new ScalarSet(0);

export class OpenNumber implements ImplicitlyCopyable {
    readonly type: TypeId;

    private constructor(
        type: TypeId,
        whole: NumericBits | null,
        small: NumericBits,
        single: NumericBits,
        double: NumericBits,
    ) {
        design();
    }

    static write(type: TypeId, set: ScalarSet, value: Literal, negative: boolean): OpenNumber | NumericDomain {
        design();
    }

    value(domain: NumericDomain): Scalar {
        design();
    }

    /** [lld] Index by the representations compared by same. Equality still compares every word. */
    hash(): uint32 {
        design();
    }

    same(other: OpenNumber): boolean {
        design();
    }
}

/** [lld] The operator in a checked generic expression, before a numeric domain is chosen.
 * A conversion names its destination. */
export type OpenForm = NumericOperator | WrappingOperator | Relation | TypeId;

/** [lld] Destination for a conversion, right operand type for a binary form, null for a unary
 * form. A right operand is supplied exactly for a binary form. */
export function openSecond(form: OpenForm, right: TypeId | null): TypeId | null {
    design();
}

/** [lld] Compare the operators before any type substitution. A wrapping operator and the
 * ordinary operator are different. For conversions compare the destination types. */
export function sameOpenForm(left: OpenForm, right: OpenForm): boolean {
    design();
}

export class ClosedRelation implements ImplicitlyCopyable {
    readonly relation: Relation;
    readonly domain: NumericDomain;

    constructor(relation: Relation, domain: NumericDomain) {
        design();
    }
}

export type ClosedOperation = NumericOperation | ClosedRelation | NumericConversion;

export class OpenOperation implements ImplicitlyCopyable {
    readonly form: OpenForm;
    readonly type: TypeId;

    constructor(form: OpenForm, type: TypeId) {
        design();
    }

    /** [lld]
     * A WrappingOperator closes through NumericOperation.wrapping. Ordinary numeric syntax
     * closes through select. Never infer the policy from the closed type alone. A modular
     * operation cannot raise a language fault for any admitted member.
     */
    /** [lld] For a computation already known to admit failure, select
     * the integer fault of the underlying operator or the conversion fault.
     * Relations never admit failure. */
    fault(): Fault {
        design();
    }

    close(domain: NumericDomain, destination: NumericDomain | null): ClosedOperation {
        design();
    }

    fails(set: ScalarSet, count: NumericBits | null): boolean {
        design();
    }
}

export type SelectedOperation = NumericOperation | OpenOperation;

export function shifts(operation: SelectedOperation): boolean {
    design();
}

export function exceededWidth(set: ScalarSet, count: uint32): uint32 | null {
    design();
}
