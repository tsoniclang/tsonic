/** [lld]
 * Data and work: Exact scalar values and their domains
 * Excludes: closed constants, which are in `core/storage/constant` because one can be a function; mutable evaluation
 *   frames
 */

import { design } from "../../design.js";
import { Kind, kindBoolean } from "./domains.js";
import { type NumericDomain } from "../../names/declarations/standard.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { NumericBits } from "../../platform/bits.js";

// A literal in a char position must contain exactly one Unicode scalar.
export function oneCharacter(value: string): Scalar | null {
    design();
}

export function scalarValue(code: uint32): boolean {
    design();
}

export class Scalar implements ImplicitlyCopyable {
    readonly kind: Kind;
    readonly bits: NumericBits;

    private constructor(kind: Kind, bits: NumericBits) {
        this.kind = kind;
        this.bits = bits;
    }

    static number(domain: NumericDomain, bits: NumericBits): Scalar {
        design();
    }
    static typeKey(position: uint32): Scalar {
        design();
    }
    /** [lld] Invert typeKey. A selected key must be a uint32 with all three
     * higher words clear. Reject any other representation before grouping. */
    typeKeyPosition(): uint32 {
        design();
    }
    static character(value: uint32): Scalar {
        design();
    }
    static logical(value: boolean): Scalar {
        return new Scalar(kindBoolean, value ? new NumericBits(0, 0, 0, 1) : zeroBits);
    }
    static absent(): Scalar {
        design();
    }

    booleanValue(): boolean | null {
        design();
    }
}

export const zeroBits = new NumericBits(0, 0, 0, 0);

export function truth(value: boolean): Scalar {
    design();
}
