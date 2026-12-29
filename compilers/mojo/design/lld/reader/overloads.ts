import { design } from "../design.js";
import { DocFunction } from "./document";
import { Omission } from "./forms";

export class Overload {
    readonly text: string;
    readonly form: string;
    readonly resultKind: boolean;
    readonly conversions: string[];
    readonly changes: boolean[];

    constructor(
        text: string,
        form: string,
        conversions: owned<string[]>,
        changes: owned<boolean[]>,
        resultKind: boolean,
    ) {
        design();
    }

    converts(): boolean {
        design();
    }
}

export class CallForm {
    readonly owner: string;
    readonly result: string;
    readonly standard: boolean;

    constructor(owner: string, result: string, standard: boolean) {
        design();
    }
}

export function scalarCasts(): Overload[] {
    design();
}

export function scalarKeeps(): Overload[] {
    design();
}

export function overloadsOf(row: DocFunction, call: CallForm): Overload[] | Omission {
    design();
}
