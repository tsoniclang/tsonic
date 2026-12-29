import { design } from "../../design.js";
import { type Selection } from "@program/targets/selection/selection";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { CSharpOptions } from "./options.js";

export function selectName(
    program: Program,
    options: mut<CSharpOptions>,
    module: string,
    name: string,
): Refusal | null {
    design();
}

export function selectExports(program: Program, options: CSharpOptions): Selection | Refusal {
    design();
}
