import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { Tree } from "../../tree/tree.js";

export function itemPolicies(program: Program, layout: mut<Layout>, tree: mut<Tree>): void {
    design();
}
