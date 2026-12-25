import { Kind, kindAbsence, kindBoolean } from "./domains.js";
import { type NumericDomain } from "../../names/declarations/standard.js";
import { type ImplicitlyCopyable } from "../../platform/core.js";
import { NumericBits } from "../../platform/bits.js";

export class Scalar implements ImplicitlyCopyable {
    readonly kind: Kind;
    readonly bits: NumericBits;

    private constructor(kind: Kind, bits: NumericBits) {
        this.kind = kind;
        this.bits = bits;
    }

    static number(domain: NumericDomain, bits: NumericBits): Scalar { return new Scalar(new Kind(domain), bits); }
    static logical(value: boolean): Scalar { return new Scalar(kindBoolean, value ? new NumericBits(0, 1) : zeroBits); }
    static absent(): Scalar { return new Scalar(kindAbsence, zeroBits); }

    booleanValue(): boolean | null { return this.kind.same(kindBoolean) ? this.bits.low === 1 : null; }
}

export const zeroBits = new NumericBits(0, 0);
const trueScalar = Scalar.logical(true);
const falseScalar = Scalar.logical(false);

export function truth(value: boolean): Scalar { return value ? trueScalar : falseScalar; }
