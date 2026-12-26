import { domainFloat16, domainBFloat16, domainFloat32, domainFloat64, domainInt16, domainInt32, domainInt64, domainInt8, domainUInt16, domainUInt32,
    domainUInt64, domainUInt8, NumericDomain } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import { Error, is, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { NumericOperator, shift } from "../../syntax/tokens/operators.js";
import { floating } from "../domains/domains.js";
import { arithmeticFails, conversionFails } from "./faults.js";
import type { Literal } from "../domains/literals.js";
import { encodeLiteral, widthOf } from "../domains/numbers.js";
import { convertingTo, modeChecked, NumericConversion, NumericOperation, Relation } from "../domains/operators.js";
import type { TypeId } from "../rows/type-rows.js";
import { Scalar, zeroBits } from "../domains/value.js";

// How many numeric types there are. The order of their positions is the one in which findings and descriptions name them.
export const numericTypes: uint32 = 12;

export function domainAt(position: uint32): NumericDomain {
    if (position === 0) return domainInt8;
    if (position === 1) return domainInt16;
    if (position === 2) return domainInt32;
    if (position === 3) return domainInt64;
    if (position === 4) return domainUInt8;
    if (position === 5) return domainUInt16;
    if (position === 6) return domainUInt32;
    if (position === 7) return domainUInt64;
    if (position === 8) return domainFloat16;
    if (position === 9) return domainBFloat16;
    if (position === 10) return domainFloat32;
    if (position === 11) return domainFloat64;
    throw new Error("Expected a numeric type");
}

function bitOf(domain: NumericDomain): uint32 {
    const one: uint32 = 1;
    for (let position: uint32 = 0; position < numericTypes; position += 1) {
        if (domainAt(position).same(domain)) return one << position;
    }
    throw new Error("Missing numeric type");
}

// The numeric types that a type can be.
export class NumberSet implements ImplicitlyCopyable {
    readonly bits: uint32;

    constructor(bits: uint32) { this.bits = bits; }

    static of(domain: NumericDomain): NumberSet { return new NumberSet(bitOf(domain)); }

    joined(domain: NumericDomain): NumberSet { return new NumberSet(this.bits | bitOf(domain)); }
    at(position: uint32): boolean { return ((this.bits >> position) & 1) !== 0; }
    has(domain: NumericDomain): boolean { return (this.bits & bitOf(domain)) !== 0; }
    contains(other: NumberSet): boolean { return (other.bits & ~this.bits) === 0; }
    same(other: NumberSet): boolean { return this.bits === other.bits; }
    // More than one.
    several(): boolean { return this.bits !== 0 && (this.bits & (this.bits - 1)) !== 0; }

    // The first type that is an integer or, if asked for that, none. Null if there is no such type.
    first(integer: boolean): NumericDomain | null {
        for (let position: uint32 = 0; position < numericTypes; position += 1) {
            const domain = domainAt(position);
            if (this.at(position) && floating(domain) !== integer) return domain;
        }
        return null;
    }
}

export const noNumbers = new NumberSet(0);

// A written number whose type is a parameter. For the integers it has the two's complement in 64 bits. The bits of a kind that is
// no member are zero.
export class OpenNumber implements ImplicitlyCopyable {
    readonly type: TypeId;
    private readonly whole: NumericBits;
    private readonly small: NumericBits;
    private readonly single: NumericBits;
    private readonly double: NumericBits;

    private constructor(type: TypeId, whole: NumericBits, small: NumericBits, single: NumericBits, double: NumericBits) {
        this.type = type;
        this.whole = whole;
        this.small = small;
        this.single = single;
        this.double = double;
    }

    // The first member that does not have the number, if there is one.
    static write(type: TypeId, set: NumberSet, value: Literal, negative: boolean): OpenNumber | NumericDomain {
        for (let position: uint32 = 0; position < numericTypes; position += 1) {
            if (set.at(position) && encodeLiteral(value, negative, domainAt(position)) === null) return domainAt(position);
        }
        const whole = set.first(true) === null ? null : encodeLiteral(value, negative, negative ? domainInt64 : domainUInt64);
        const half = set.has(domainFloat16) ? encodeLiteral(value, negative, domainFloat16) : null;
        const bfloat = set.has(domainBFloat16) ? encodeLiteral(value, negative, domainBFloat16) : null;
        const small = new NumericBits(half === null ? 0 : half.low, bfloat === null ? 0 : bfloat.low);
        const single = set.has(domainFloat32) ? encodeLiteral(value, negative, domainFloat32) : null;
        const double = set.has(domainFloat64) ? encodeLiteral(value, negative, domainFloat64) : null;
        return new OpenNumber(type, whole ?? zeroBits, small, single ?? zeroBits, double ?? zeroBits);
    }

    value(domain: NumericDomain): Scalar {
        if (domain.same(domainFloat16)) return Scalar.number(domain, new NumericBits(0, this.small.high));
        if (domain.same(domainBFloat16)) return Scalar.number(domain, new NumericBits(0, this.small.low));
        if (domain.same(domainFloat32)) return Scalar.number(domain, this.single);
        if (domain.same(domainFloat64)) return Scalar.number(domain, this.double);
        const width = widthOf(domain);
        if (width === 64) return Scalar.number(domain, this.whole);
        const all: uint32 = 0xffff_ffff;
        return Scalar.number(domain, new NumericBits(0, this.whole.low & (all >> (32 - width))));
    }

    same(other: OpenNumber): boolean {
        return this.whole.low === other.whole.low && this.whole.high === other.whole.high
            && this.small.high === other.small.high && this.small.low === other.small.low
            && this.single.low === other.single.low
            && this.double.low === other.double.low && this.double.high === other.double.high;
    }
}

// An operator, a comparison, or the target of a conversion.
type OpenForm = NumericOperator | Relation | NumericDomain;

// A comparison after its type is known.
export class ClosedRelation implements ImplicitlyCopyable {
    readonly relation: Relation;
    readonly domain: NumericDomain;

    constructor(relation: Relation, domain: NumericDomain) {
        this.relation = relation;
        this.domain = domain;
    }
}

export type ClosedOperation = NumericOperation | ClosedRelation | NumericConversion;

// An operation on values of a type parameter. The type of an instance gives the domain.
export class OpenOperation implements ImplicitlyCopyable {
    readonly form: OpenForm;
    readonly type: TypeId;
    readonly checked: boolean;

    constructor(form: OpenForm, type: TypeId, checked: boolean) {
        this.form = form;
        this.type = type;
        this.checked = checked;
    }

    close(domain: NumericDomain): ClosedOperation {
        const form = this.form;
        if (is<NumericOperator>(form)) return NumericOperation.select(form, domain, this.checked);
        if (is<Relation>(form)) return new ClosedRelation(form, domain);
        return convertingTo(domain, form, this.checked);
    }

    // Whether `checked` has a meaning for the operation in every member.
    checkable(set: NumberSet): boolean {
        for (let position: uint32 = 0; position < numericTypes; position += 1) {
            if (!set.at(position)) continue;
            const closed = this.close(domainAt(position));
            if (is<ClosedRelation>(closed)) return false;
            const mode = is<NumericOperation>(closed) ? closed.policy : closed.policy;
            if (!mode.same(modeChecked)) return false;
        }
        return true;
    }

    // Whether the operation can fail in one member. Of the operands only the count of a shift is known.
    fails(set: NumberSet, count: NumericBits | null): boolean {
        for (let position: uint32 = 0; position < numericTypes; position += 1) {
            if (!set.at(position)) continue;
            const closed = this.close(domainAt(position));
            if (is<NumericOperation>(closed) && arithmeticFails(closed, null, count)) return true;
            if (is<NumericConversion>(closed) && conversionFails(closed, null)) return true;
        }
        return false;
    }

}

// An operation as the checker selects it.
export type SelectedOperation = NumericOperation | OpenOperation;

export function shifts(operation: SelectedOperation): boolean {
    if (is<NumericOperation>(operation)) return shift(operation.operator);
    const form = operation.form;
    return is<NumericOperator>(form) && shift(form);
}

// The width of the first member for which the count of a shift is too high. Null if it is right for all.
export function exceededWidth(set: NumberSet, count: uint32): uint32 | null {
    for (let position: uint32 = 0; position < numericTypes; position += 1) {
        if (set.at(position) && count >= widthOf(domainAt(position))) return widthOf(domainAt(position));
    }
    return null;
}
