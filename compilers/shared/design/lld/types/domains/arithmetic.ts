/** [lld]
 * Data and work: Calculate, compare or convert in the selected domain, return value or fault
 * Excludes: target-specific operations
 */

import { design } from "../../design.js";
import { type NumericDomain } from "../../names/declarations/standard.js";
import { type Fault } from "./operators.js";
import { type NumericOperator } from "../../syntax/tokens/operators.js";
import { NumericBits } from "../../platform/bits.js";
import { type mut } from "../../platform/core.js";

export function fitInteger(bits: NumericBits, source: NumericDomain, destination: NumericDomain): NumericBits | null {
    design();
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

    calculate(
        this: mut<Calculation>,
        operator: NumericOperator,
        domain: NumericDomain,
        first: NumericBits,
        second: NumericBits | null,
    ): NumericBits | null {
        design();
    }
}
