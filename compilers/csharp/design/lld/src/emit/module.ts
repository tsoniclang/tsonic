import type { Routine } from "../tree/routine.js";
import type { Alternatives } from "../layout/view.js";
import type { CSharpOptions } from "../selection/options.js";
import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Layout } from "../layout/layout.js";
import { Tree } from "../tree/tree.js";

/** [lld] Reserve and write each reached host variant and closure before sealing the native type inventory. Device demands have already been refused before binding. */
export function reserveModule(program: Program, choices: Alternatives, layout: mut<Layout>, options: CSharpOptions, main: uint32 | null): Tree | Refusal {
    design();
}

/** [lld] After reserveModule calls writeBody once per definition, materialize the native environment, dispatch and release helpers. */
export function emitModule(
    program: Program,
    choices: Alternatives,
    layout: mut<Layout>,
    tree: mut<Tree>,
): Refusal | null {
    design();
}

/** [lld] Mark selected entries and closed dispatch suppliers that need an explicit receiver before building any method. */
function entries(program: Program, choices: Alternatives, layout: mut<Layout>, main: uint32 | null): void {
    design();
}

/** [lld] Reserve the erased native signature once. Retain an authored hook on its record whenever representable. */
export function reserveMember(layout: mut<Layout>, row: mut<Routine>): void {
    design();
}

/** [lld] CLR name and parameter signature after erasure, excluding the result. */
function memberKey(row: Routine, receiver: uint32): string {
    design();
}
