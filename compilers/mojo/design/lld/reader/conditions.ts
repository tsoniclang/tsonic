import { design } from "../design.js";

export class Unknown implements Copy {}
export class None implements Copy {}
export class Required implements Copy {}
export class Stated implements Copy {
    readonly text: string | null;
    constructor(text: string | null) {
        design();
    }
}
export type ConditionEvidence = Unknown | None | Required | Stated;

export function evidence(proved: boolean, name: string, documentation: string): ConditionEvidence {
    design();
}
