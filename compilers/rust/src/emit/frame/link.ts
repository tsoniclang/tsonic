import { Id } from "@base/identity/id";
import type { ModuleKey } from "@source/project";
import { concat, decimal } from "../../platform/format.js";

import type { borrow, mut, uint32 } from "@platform/core";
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

// `main.ts:3:9`. The module has the name that its package gives it, so the text is the same wherever the package lies.
export function placeText(program: Program, site: SourceSite): string {
    for (let i: uint32 = 0; i < program.modules(); i += 1) {
        const id = new Id<ModuleKey>(i);
        const module = program.module(id);
        if (module.packageInstance === site.instance && module.name === site.source) {
            const at = program.position(id, site.start);
            const line = concat(concat(site.source, ":"), decimal(at.line + 1));
            return concat(concat(line, ":"), decimal(at.column + 1));
        }
    }
    return site.source;
}
