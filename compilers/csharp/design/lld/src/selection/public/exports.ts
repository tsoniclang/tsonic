import { design } from "../../../design.js";
import { type Selection } from "@program/targets/publication/select";
import type { Assembly, Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { CSharpOptions } from "../options.js";

/** [lld] Append a project module and public name as an ordered choice. This does not start selection. */
export function selectName(
    program: Program,
    options: mut<CSharpOptions>,
    module: string,
    name: string,
): Refusal | null {
    design();
}

/** [lld] The sole call to select(assembly, options.entries). Convert a selection issue at its original choice or demand site. */
export function selectExports(assembly: mut<Assembly>, options: CSharpOptions): Selection | Refusal {
    design();
}
