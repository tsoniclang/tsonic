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

export function printModule(tree: Tree): PrintedModule {
    design();
}
