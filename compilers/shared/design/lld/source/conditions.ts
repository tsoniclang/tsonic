/** [lld]
 * Owns: Reader evidence of absence, obligation or an explicit condition, distinct from missing evidence
 * Excludes: comparing contracts
 */

import { design } from "../design.js";
import { type owned, type ImplicitlyCopyable } from "../platform/core.js";

export class AboveMinimum implements ImplicitlyCopyable {}

export class Residual implements ImplicitlyCopyable {
    readonly text: string;
    constructor(text: owned<string>) {
        design();
    }
}

export type Condition = AboveMinimum | Residual | null;

export class Unknown implements ImplicitlyCopyable {}
export class None implements ImplicitlyCopyable {}
export class Required implements ImplicitlyCopyable {}

export class Stated implements ImplicitlyCopyable {
    readonly condition: AboveMinimum | Residual;

    constructor(condition: AboveMinimum | Residual) {
        design();
    }
}

export type ConditionEvidence = Unknown | None | Required | Stated;

export function coversCondition(author: ConditionEvidence, reader: ConditionEvidence): boolean {
    design();
}

export function validEvidence(evidence: ConditionEvidence): boolean {
    design();
}
