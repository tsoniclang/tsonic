import { design } from "../../design.js";
import type { Assembly } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import { Refusal } from "@program/targets/refusal";
import type { CSharpOptions } from "./options.js";

export class CSharpSelection {
    readonly main: uint32 | null;
    readonly selected: Selection;

    constructor(main: uint32 | null, selected: owned<Selection>) {
        design();
    }
}

/** [lld] Call selectExports once against the owning assembly. Refuse unsupported device demands before Supply at the first selected site. */
export function selectProgram(assembly: mut<Assembly>, options: CSharpOptions): CSharpSelection | Refusal {
    design();
}
