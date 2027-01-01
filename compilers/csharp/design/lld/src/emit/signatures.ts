import { design } from "../design.js";
import type { Layout } from "../layout/layout.js";
import type { Routine } from "../tree/routine.js";
import { type Tree } from "../tree/tree.js";

export function enterTree(layout: Layout, tree: mut<Tree>, bodies: owned<Routine[]>): void {
    design();
}
