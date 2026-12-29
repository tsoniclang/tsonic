/** [lld]
 * Data and work: `NumberSet`, the numeric types of a bound in their fixed order; `OpenNumber`, a written number with
 *   the bits for each member; `OpenOperation`, an operation whose numeric type is a parameter, and its closed form
 * Excludes: forming the set from a declaration, the rules of typing
 */

import { design } from "../../design.js";
import { NumericDomain, numericTypes } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { NumericOperator } from "../../syntax/tokens/operators.js";
import { Kind } from "../domains/domains.js";
import type { Literal } from "../domains/literals.js";
import { NumericConversion, NumericOperation, Relation } from "../domains/operators.js";
import type { TypeId } from "../rows/type-rows.js";
import { Scalar } from "../domains/value.js";

export const scalarCount: uint32 = numericTypes + 2;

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
        whole: NumericBits,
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

    same(other: OpenNumber): boolean {
        design();
    }
}

type OpenForm = NumericOperator | Relation | NumericDomain;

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

    close(domain: NumericDomain): ClosedOperation {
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
