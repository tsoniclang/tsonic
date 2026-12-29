import { concat } from "../../platform/format.js";

import type { borrow, mut } from "@platform/core";
import type { Program, SourceSite } from "@program/rows/program";
import type { Tree } from "../../tree/tree.js";
import type { Layout } from "../../layout/layout.js";

export class Link {
    tree: mut<Tree, tree>;
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    constructor(tree: mut<Tree>, program: Program, layout: Layout) {
        this.tree = tree;
        this.program = program;
        this.layout = layout;
    }
}

export function placeText(program: Program, site: SourceSite): string {
    return concat(concat(site.instance, "/"), site.source);
}
