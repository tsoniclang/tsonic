import type { DispatchRequest } from "../../layout/requirements.js";
import { design } from "../../../design.js";
import type { Alternatives } from "../../layout/view.js";
import type { Program } from "@program/rows/program";
import { type Refusal } from "@program/targets/refusal";
import type { Layout } from "../../layout/layout.js";
import { type Dispatch, type Tree } from "../../tree/tree.js";

export function dispatch(
    program: Program,
    layout: mut<Layout>,
    choices: Alternatives,
    tree: mut<Tree>,
): Refusal | null {
    design();
}

/** [lld] Resolve one distinct requested native table and all of its executor and managed demands before publishing it. */
function publish(
    program: Program,
    layout: mut<Layout>,
    choices: Alternatives,
    tree: mut<Tree>,
    request: DispatchRequest,
): Refusal | null {
    design();
}

/** [lld] Build the CLR signature for the selected callable type. Use the recorded request for the result carrier shared by the callable and its suppliers. */
function signature(program: Program, layout: mut<Layout>, request: DispatchRequest): Dispatch | null {
    design();
}

/** [lld] Only callable values can occupy a value table. Omit routines reserved as lexical locals. A local has no externally callable CLR method, even when its signature also occurs in a delegate. */
function alternatives(layout: Layout, choices: Alternatives, row: mut<Dispatch>, targetType: uint32): void {
    design();
}
