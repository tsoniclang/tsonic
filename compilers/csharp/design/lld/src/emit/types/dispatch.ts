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
