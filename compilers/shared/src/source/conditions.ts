import { type owned, type ImplicitlyCopyable, is, type uint32 } from "../platform/core.js";
import { scalarAt, unitLength } from "../platform/strings.js";
import { unitWidth } from "../platform/text.js";

// The smallest number of the type is excluded.
export class AboveMinimum implements ImplicitlyCopyable {}

// A condition that only the author of the program can check.
export class Residual implements ImplicitlyCopyable {
    readonly text: string;
    constructor(text: owned<string>) {
        this.text = text;
    }
}

export type Condition = AboveMinimum | Residual | null;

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

function space(value: uint32): boolean {
    return (
        (value >= 9 && value <= 13) ||
        value === 32 ||
        value === 0x85 ||
        value === 0xa0 ||
        value === 0x1680 ||
        (value >= 0x2000 && value <= 0x200a) ||
        value === 0x2028 ||
        value === 0x2029 ||
        value === 0x202f ||
        value === 0x205f ||
        value === 0x3000 ||
        value === 0xfeff
    );
}

function conditionText(text: string): boolean {
    const length = unitLength(text);
    let at: uint32 = 0;
    while (at < length) {
        const value = scalarAt(text, at);
        if (value === null) {
            return false;
        }
        if (!space(value)) {
            return true;
        }
        at += unitWidth(value);
    }
    return false;
}

// Compare evidence before projecting a direct-call premise. In particular a
// fallback message on a raw declaration is never reader-authored text.
export function coversCondition(author: ConditionEvidence, reader: ConditionEvidence): boolean {
    if (is<None>(reader)) {
        return true;
    }
    if (is<Unknown>(reader)) {
        return is<Unknown>(author) || (is<Stated>(author) && is<Residual>(author.condition));
    }
    if (!is<Stated>(author)) {
        return false;
    }
    const have = author.condition;
    if (is<Required>(reader)) {
        return is<Residual>(have) && conditionText(have.text);
    }
    const need = reader.condition;
    if (is<AboveMinimum>(need)) {
        return is<AboveMinimum>(have);
    }
    return is<Residual>(have) && have.text === need.text;
}

export function validEvidence(evidence: ConditionEvidence): boolean {
    if (!is<Stated>(evidence)) {
        return true;
    }
    const condition = evidence.condition;
    return is<AboveMinimum>(condition) || conditionText(condition.text);
}
