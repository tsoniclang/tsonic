import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { Refusal } from "@program/targets/refusal";
import type { CSharpOptions } from "./options.js";

export class CSharpSelection {
    readonly main: uint32 | null;
    readonly selected: Selection;

    constructor(main: uint32 | null, selected: owned<Selection>) {
        design();
    }
}

export function selectProgram(program: Program, options: CSharpOptions): CSharpSelection | Refusal {
    design();
}
