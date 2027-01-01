import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { PolicyItem, WorkInterface } from "../../tree/item.js";
import { design } from "../../../design.js";

/** [lld] One interface for each function that a type chooses between and that an open body calls. */
export function workInterfaces(program: Program, layout: Layout): WorkInterface[] {
    design();
}

/** [lld] The policy struct of each closed type that needs a work or an end of its own. Each work forwards to the selected closed body. Its end is the selected release plan. */
export function policies(program: Program, layout: Layout): PolicyItem[] {
    design();
}
