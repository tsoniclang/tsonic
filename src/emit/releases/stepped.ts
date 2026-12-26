import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { armType } from "../../layout/shape.js";
import { Reference } from "../../tree/expression.js";
import { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";
import { expand } from "./step.js";

export function stepped(program: Program, layout: Layout, tree: mut<Tree>): void {
    for (const type of layout.structs) {
        if (layout.releasing.group(type) === null) continue;
        let step = new Routine(type.position, armType(program, type));
        expand(program, layout.releasing, type, new Reference(0), step);
        tree.steps.add(move(step));
    }
}
