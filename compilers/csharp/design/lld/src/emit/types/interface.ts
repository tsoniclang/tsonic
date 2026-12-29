import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { Alternatives } from "../../layout/view.js";
import { Dispatch } from "../../tree/tree.js";

export function delivery(
    program: Program,
    layout: mut<Layout>,
    choices: Alternatives,
    type: uint32,
    slot: uint32,
): Dispatch | null {
    design();
}
