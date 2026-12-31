import { design } from "../../design.js";
import type { List } from "@platform/list";
import { type owned } from "@platform/core";
import type { Tree } from "../tree/tree.js";

export class PrintedModule {
    sources: List<string> | null;
    readonly text: string;
    readonly mappings: string;

    constructor(text: string, mappings: string, sources: owned<List<string> | null>) {
        design();
    }
}

/** [lld] Print class comments before constructor comments also when the constructor is a free function. After assigning names, mark declarations exported by their resolved spelling and print their export prefix after the comments. Keep aliases and re-exports separate. Measure each adjacent import group once using resolved spellings. Keep one declaration for the group and wrap names beyond 120 columns. */
export function printModule(tree: Tree): PrintedModule {
    design();
}
