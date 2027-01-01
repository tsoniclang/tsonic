import { scalarAt, unitLength } from "../../platform/strings.js";
import { unitWidth } from "../../platform/text.js";
import { Kind, kindAbsence, kindBoolean, kindChar, kindUInt32 } from "./domains.js";
import { domainUInt32, type NumericDomain } from "../../names/declarations/standard.js";
import { Error, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { NumericBits } from "../../platform/bits.js";

// A literal in a char position must contain exactly one Unicode scalar.
export function oneCharacter(value: string): Scalar | null {
    const scalar = scalarAt(value, 0);
    return scalar !== null && unitLength(value) === unitWidth(scalar) ? Scalar.character(scalar) : null;
}

export function scalarValue(code: uint32): boolean {
    return code < 0xd800 || (code > 0xdfff && code <= 0x10ffff);
}

export class Scalar implements ImplicitlyCopyable {
    readonly kind: Kind;
    readonly bits: NumericBits;

    private constructor(kind: Kind, bits: NumericBits) {
        this.kind = kind;
        this.bits = bits;
    }

    static number(domain: NumericDomain, bits: NumericBits): Scalar {
        return new Scalar(new Kind(domain), bits);
    }
    static typeKey(position: uint32): Scalar {
        return Scalar.number(domainUInt32, new NumericBits(0, 0, 0, position));
    }
    typeKeyPosition(): uint32 {
        if (!this.kind.same(kindUInt32) || this.bits.word0 !== 0 || this.bits.word1 !== 0 || this.bits.word2 !== 0) {
            throw new Error("A type identity must fit in one uint32");
        }
        return this.bits.word3;
    }
    static character(value: uint32): Scalar {
        return new Scalar(kindChar, new NumericBits(0, 0, 0, value));
    }
    static logical(value: boolean): Scalar {
        return new Scalar(kindBoolean, value ? new NumericBits(0, 0, 0, 1) : zeroBits);
    }
    static absent(): Scalar {
        return new Scalar(kindAbsence, zeroBits);
    }

    booleanValue(): boolean | null {
        return this.kind.same(kindBoolean) ? this.bits.word3 === 1 : null;
    }
}

export const zeroBits = new NumericBits(0, 0, 0, 0);
const trueScalar = Scalar.logical(true);
const falseScalar = Scalar.logical(false);

export function truth(value: boolean): Scalar {
    return value ? trueScalar : falseScalar;
}
