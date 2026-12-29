import type { DispatchRequest } from "../../layout/requirements.js";
import { design } from "../../../design.js";
import type { Alternatives } from "../../layout/view.js";
import type { Program } from "@program/rows/program";
import { type Refusal } from "@program/targets/refusal";
import type { Layout } from "../../layout/layout.js";
import { type Tree } from "../../tree/tree.js";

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
