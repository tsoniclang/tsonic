/** [lld]
 * Data and work: Calculate, compare or convert in the selected domain, return value or fault
 * Excludes: target-specific operations
 */

import { design } from "../../design.js";
import { type NumericDomain } from "../../names/declarations/standard.js";
import { type Fault, type NumericOperation, type Relation } from "./operators.js";
import { type NumericOperator } from "../../syntax/tokens/operators.js";
import { NumericBits } from "../../platform/bits.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";

export function fitInteger(bits: NumericBits, source: NumericDomain, destination: NumericDomain): NumericBits | null {
    design();
}

/** [lld]
 * An ordinary integer result outside its domain is invalid as a constant. This is neither
 * a catchable Fault nor an unknown value. Retain the domain for the source diagnostic.
 */
export class IntegerOverflow implements ImplicitlyCopyable {
    readonly domain: NumericDomain;

    constructor(domain: NumericDomain) {
        design();
    }
}

export class Calculation {
    constructor() {
        design();
    }

    takeFault(this: mut<Calculation>): Fault | null {
        design();
    }

    bounds(this: mut<Calculation>): null {
        design();
    }

    convert(
        this: mut<Calculation>,
        bits: NumericBits,
        source: NumericDomain,
        destination: NumericDomain,
    ): NumericBits | null {
        design();
    }

    /** [lld] Compare numeric values in their selected domain, including unordered floats. */
    relates(
        this: mut<Calculation>,
        relation: Relation,
        domain: NumericDomain,
        left: NumericBits,
        right: NumericBits,
    ): boolean {
        design();
    }

    equal(this: mut<Calculation>, left: NumericBits, right: NumericBits, domain: NumericDomain): boolean {
        design();
    }

    compare(
        this: mut<Calculation>,
        operator: NumericOperator,
        domain: NumericDomain,
        first: NumericBits,
        second: NumericBits,
    ): boolean {
        design();
    }

    /** [lld]
     * Use the selected policy, never the host compiler's overflow mode. For Target prove
     * representability before truncation. Compute in Wide, including products of two 128-bit
     * operands. Test that storing and interpreting the candidate bits in the selected
     * domain recovers the exact result. On failure return IntegerOverflow without setting a fault.
     * Wrapping keeps the low bits at each step. For integer Power start at one, consume
     * the uint32 exponent from the low bit, multiply when set and square only if bits
     * remain. Use the same product rule for each necessary multiplication. Never truncate
     * the exponent to the base width. Existing faults alone use the null and takeFault path.
     */
    calculate(
        this: mut<Calculation>,
        operation: NumericOperation,
        first: NumericBits,
        second: NumericBits | null,
    ): NumericBits | IntegerOverflow | null {
        design();
    }
}
