import { design } from "../design.js";
import type { Program } from "@program/rows/program";
import { Output } from "@command/output/output";
import { Plan } from "@command/project/plan";
import { OutputOrder } from "../src/selection/exports";
import { MojoOptions } from "../src/project/options";
import { Reader } from "../reader/describe";

/** [lld] Compare ordinary parameters and the exact trailing origin bounds separately.
 * Only source arguments contribute type bounds to selection.
 */
export function supplied(
    program: Program,
    order: OutputOrder,
    options: mut<MojoOptions>,
    reader: Reader,
    output: mut<Output>,
): void {
    design();
}

export function link(
    program: Program,
    order: OutputOrder,
    plan: Plan,
    options: mut<MojoOptions>,
    output: mut<Output>,
): string[] {
    design();
}
