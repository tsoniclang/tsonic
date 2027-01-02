import { WrappingOperator } from "../../names/declarations/core.js";
import {
    domainAt,
    domainFloat16,
    domainBFloat16,
    domainFloat32,
    domainFloat64,
    domainInt128,
    domainUInt128,
    NumericDomain,
    numericTypes,
} from "../../names/declarations/standard.js";
import { hashPair } from "../../platform/words.js";
import { NumericBits } from "../../platform/bits.js";
import { Error, is, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { NumericOperator, opAdd, opComplement, opNegate, opPositive, shift } from "../../syntax/tokens/operators.js";
import { floating, Kind, kindBoolean, kindString, kindChar } from "../domains/domains.js";
import { arithmeticFails } from "./faults.js";
import type { Literal } from "../domains/literals.js";
import { encodeLiteral, widthOf } from "../domains/numbers.js";
import {
    type Fault,
    arithmeticFault,
    faultConversionRange,
    convertingTo,
    NumericConversion,
    NumericOperation,
    Relation,
} from "../domains/operators.js";
import type { TypeId } from "../rows/type-rows.js";
import { Scalar, zeroBits } from "../domains/value.js";

function bitOf(domain: NumericDomain): uint32 {
    const one: uint32 = 1;
    return one << domain.position;
}

export const scalarCount: uint32 = numericTypes + 3;

export function scalarKind(position: uint32): Kind {
    if (position < numericTypes) {
        return new Kind(domainAt(position));
    }
    return position === numericTypes ? kindBoolean : position === numericTypes + 1 ? kindString : kindChar;
}

// The catalog order is also the diagnostic order. A set describes a
// choice of one type for a parameter, never a tagged value.
export class ScalarSet implements ImplicitlyCopyable {
    readonly bits: uint32;

    constructor(bits: uint32) {
        this.bits = bits;
    }

    static of(domain: NumericDomain): ScalarSet {
        return new ScalarSet(bitOf(domain));
    }

    static member(kind: Kind): ScalarSet | null {
        const domain = kind.domain();
        if (domain !== null) {
            return ScalarSet.of(domain);
        }
        const one: uint32 = 1;
        if (kind.same(kindBoolean)) {
            return new ScalarSet(one << numericTypes);
        }
        if (kind.same(kindChar)) {
            return new ScalarSet(one << (numericTypes + 2));
        }
        if (kind.same(kindString)) {
            return new ScalarSet(one << (numericTypes + 1));
        }
        return null;
    }

    numeric(): boolean {
        return this.bits >> numericTypes === 0;
    }
    supplies(operator: NumericOperator): boolean {
        return operator.same(opAdd) ? this.numericOrText() : this.numeric();
    }
    numericOrText(): boolean {
        const text = ScalarSet.member(kindString);
        return text !== null && new ScalarSet(this.bits & ~text.bits).numeric();
    }
    withMembers(other: ScalarSet): ScalarSet {
        return new ScalarSet(this.bits | other.bits);
    }
    joined(domain: NumericDomain): ScalarSet {
        return new ScalarSet(this.bits | bitOf(domain));
    }
    at(position: uint32): boolean {
        return ((this.bits >> position) & 1) !== 0;
    }
    has(domain: NumericDomain): boolean {
        return (this.bits & bitOf(domain)) !== 0;
    }
    contains(other: ScalarSet): boolean {
        return (other.bits & ~this.bits) === 0;
    }
    same(other: ScalarSet): boolean {
        return this.bits === other.bits;
    }
    // More than one.
    several(): boolean {
        return this.bits !== 0 && (this.bits & (this.bits - 1)) !== 0;
    }

    // The first type that is an integer or, if asked for that, none. Null if there is no such type.
    first(integer: boolean): NumericDomain | null {
        for (let position: uint32 = 0; position < numericTypes; position += 1) {
            const domain = domainAt(position);
            if (this.at(position) && floating(domain) !== integer) {
                return domain;
            }
        }
        return null;
    }
}

export const noScalars = new ScalarSet(0);

// A written number is encoded directly for each input domain. A whole number
// uses two's complement in 128 bits. When a conversion has only floating inputs,
// an integer destination takes the default floating input.
export class OpenNumber implements ImplicitlyCopyable {
    readonly type: TypeId;
    private readonly whole: NumericBits | null;
    private readonly small: NumericBits;
    private readonly single: NumericBits;
    private readonly double: NumericBits;

    private constructor(
        type: TypeId,
        whole: NumericBits | null,
        small: NumericBits,
        single: NumericBits,
        double: NumericBits,
    ) {
        this.type = type;
        this.whole = whole;
        this.small = small;
        this.single = single;
        this.double = double;
    }

    // The first member that does not have the number, if there is one.
    static write(type: TypeId, set: ScalarSet, value: Literal, negative: boolean): OpenNumber | NumericDomain {
        for (let position: uint32 = 0; position < numericTypes; position += 1) {
            if (set.at(position) && encodeLiteral(value, negative, domainAt(position)) === null) {
                return domainAt(position);
            }
        }
        const whole =
            set.first(true) === null ? null : encodeLiteral(value, negative, negative ? domainInt128 : domainUInt128);
        const half = set.has(domainFloat16) ? encodeLiteral(value, negative, domainFloat16) : null;
        const bfloat = set.has(domainBFloat16) ? encodeLiteral(value, negative, domainBFloat16) : null;
        const small = new NumericBits(0, 0, half === null ? 0 : half.word3, bfloat === null ? 0 : bfloat.word3);
        const single = set.has(domainFloat32) ? encodeLiteral(value, negative, domainFloat32) : null;
        const double = set.has(domainFloat64) ? encodeLiteral(value, negative, domainFloat64) : null;
        return new OpenNumber(type, whole, small, single ?? zeroBits, double ?? zeroBits);
    }

    value(domain: NumericDomain): Scalar {
        if (domain.same(domainFloat16)) {
            return Scalar.number(domain, new NumericBits(0, 0, 0, this.small.word2));
        }
        if (domain.same(domainBFloat16)) {
            return Scalar.number(domain, new NumericBits(0, 0, 0, this.small.word3));
        }
        if (domain.same(domainFloat32)) {
            return Scalar.number(domain, this.single);
        }
        const whole = this.whole;
        if (domain.same(domainFloat64) || whole === null) {
            return Scalar.number(domainFloat64, this.double);
        }
        const width = widthOf(domain);
        if (width === 128) {
            return Scalar.number(domain, whole);
        }
        if (width === 64) {
            return Scalar.number(domain, new NumericBits(0, 0, whole.word2, whole.word3));
        }
        const all: uint32 = 0xffff_ffff;
        return Scalar.number(domain, new NumericBits(0, 0, 0, whole.word3 & (all >> (32 - width))));
    }

    hash(): uint32 {
        return hashPair(
            hashPair(this.whole === null ? 0 : this.whole.hash(), this.small.hash()),
            hashPair(this.single.hash(), this.double.hash()),
        );
    }

    same(other: OpenNumber): boolean {
        return (
            (this.whole === null ? other.whole === null : other.whole !== null && this.whole.same(other.whole)) &&
            this.small.same(other.small) &&
            this.single.same(other.single) &&
            this.double.same(other.double)
        );
    }
}

// An operator, a comparison, or the target of a conversion.
export type OpenForm = NumericOperator | WrappingOperator | Relation | TypeId;

export function openSecond(form: OpenForm, right: TypeId | null): TypeId | null {
    const operator = is<WrappingOperator>(form) ? form.operator : form;
    if (is<NumericOperator>(operator)) {
        const unary = operator.same(opPositive) || operator.same(opNegate) || operator.same(opComplement);
        if (unary !== (right === null)) {
            throw new Error("Wrong operand count for a generic operation");
        }
        return right;
    }
    if (is<Relation>(operator)) {
        if (right === null) {
            throw new Error("Wrong operand count for a generic operation");
        }
        return right;
    }
    if (right !== null) {
        throw new Error("Conversion has no right operand");
    }
    return operator;
}

export function sameOpenForm(left: OpenForm, right: OpenForm): boolean {
    if (is<NumericOperator>(left)) {
        return is<NumericOperator>(right) && left.same(right);
    }
    if (is<WrappingOperator>(left)) {
        return is<WrappingOperator>(right) && left.operator.same(right.operator);
    }
    if (is<Relation>(left)) {
        return is<Relation>(right) && left.same(right);
    }
    if (is<NumericOperator>(right) || is<WrappingOperator>(right) || is<Relation>(right)) {
        return false;
    }
    return left.same(right);
}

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

    constructor(form: OpenForm, type: TypeId) {
        this.form = form;
        this.type = type;
    }

    fault(): Fault {
        const form = this.form;
        const operator = is<WrappingOperator>(form) ? form.operator : form;
        if (is<NumericOperator>(operator)) {
            const fault = arithmeticFault(operator, null);
            if (fault !== null) {
                return fault;
            }
        } else if (!is<Relation | WrappingOperator>(form)) {
            return faultConversionRange;
        }
        throw new Error("Missing checked open arithmetic fault");
    }

    close(domain: NumericDomain, destination: NumericDomain | null): ClosedOperation {
        const form = this.form;
        if (is<WrappingOperator>(form)) {
            return NumericOperation.wrapping(form, domain);
        }
        if (is<NumericOperator>(form)) {
            return NumericOperation.select(form, domain);
        }
        if (is<Relation>(form)) {
            return new ClosedRelation(form, domain);
        }
        if (destination === null) {
            throw new Error("Missing numeric conversion destination");
        }
        return convertingTo(domain, destination);
    }

    // Whether arithmetic can fail in one member. Of the operands only the count of a shift is known.
    fails(set: ScalarSet, count: NumericBits | null): boolean {
        for (let position: uint32 = 0; position < numericTypes; position += 1) {
            if (!set.at(position)) {
                continue;
            }
            const closed = this.close(domainAt(position), null);
            if (is<NumericOperation>(closed) && arithmeticFails(closed, count)) {
                return true;
            }
        }
        return false;
    }
}

// An operation as the checker selects it.
export type SelectedOperation = NumericOperation | OpenOperation;

export function shifts(operation: SelectedOperation): boolean {
    if (is<NumericOperation>(operation)) {
        return shift(operation.operator);
    }
    const form = operation.form;
    return is<NumericOperator>(form) && shift(form);
}

// The width of the first member for which the count of a shift is too high. Null if it is right for all.
export function exceededWidth(set: ScalarSet, count: uint32): uint32 | null {
    for (let position: uint32 = 0; position < numericTypes; position += 1) {
        if (set.at(position) && count >= widthOf(domainAt(position))) {
            return widthOf(domainAt(position));
        }
    }
    return null;
}
