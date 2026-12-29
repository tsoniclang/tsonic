import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { Struct } from "../../tree/item.js";
import { Refusal } from "@program/targets/refusal";
import type { Publication } from "../../tree/publication.js";
import type { Tree } from "../../tree/tree.js";

export function retained(
    program: Program,
    tree: mut<Tree>,
    types: mut<Struct[]>,
    exports: mut<Publication[]>,
): Refusal | null {
    design();
}
