import { type ImplicitlyCopyable, is } from "../platform/core.js";
import { AboveMinimum, Residual } from "./facts.js";

// A missing fact cannot discharge an authored condition. Required need not have prose.
export class Unknown implements ImplicitlyCopyable {}
export class None implements ImplicitlyCopyable {}
export class Required implements ImplicitlyCopyable {}

export class Stated implements ImplicitlyCopyable {
    readonly condition: AboveMinimum | Residual;

    constructor(condition: AboveMinimum | Residual) {
        this.condition = condition;
    }
}

export type ConditionEvidence = Unknown | None | Required | Stated;

export function validEvidence(evidence: ConditionEvidence): boolean {
    if (!is<Stated>(evidence)) return true;
    const condition = evidence.condition;
    return is<AboveMinimum>(condition) || condition.text !== "";
}
