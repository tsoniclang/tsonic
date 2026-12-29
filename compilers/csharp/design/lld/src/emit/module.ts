import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Selection } from "@program/targets/control/select";
import type { Layout } from "../layout/layout.js";
import { Tree } from "../tree/tree.js";

/** [lld] Reserve and write each reached host variant and closure before sealing the native type inventory. Device demands have already been refused before binding. */
export function reserveModule(program: Program, selected: Selection, layout: mut<Layout>): Tree | Refusal {
    design();
}

/** [lld] After reserveModule calls writeBody once per definition, materialize the native environment, dispatch and release helpers. */
export function emitModule(
    program: Program,
    selected: Selection,
    layout: mut<Layout>,
    tree: mut<Tree>,
): Refusal | null {
    design();
}

/** [lld] Attach the declared members and selected entry to their reserved names. */
export function selectMembers(selected: Selection, tree: mut<Tree>, main: uint32 | null): void {
    design();
}
