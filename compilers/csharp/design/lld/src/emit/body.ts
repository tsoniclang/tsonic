import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { CSharpOptions } from "../selection/options.js";
import type { Layout } from "../layout/layout.js";
import type { Routine } from "../tree/routine.js";
import type { Selection } from "@program/targets/control/select";
import type { Refusal } from "@program/targets/refusal";

/** [lld] Obtain the exact selected body. Choose its native homes, project cleanup once, visit the root and finish one routine with its original signature, failure convention and marks. */
export function writeBody(
    program: Program,
    selected: Selection,
    layout: mut<Layout>,
    number: uint32,
    options: CSharpOptions,
): Routine | Refusal {
    design();
}
