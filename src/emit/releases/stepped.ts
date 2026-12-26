import { kindMap } from "@types/domains/domains";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { armType } from "../../layout/shape.js";
import { Reference } from "../../tree/expression.js";
import { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";
import { expand, stepRelease } from "./step.js";

export function stepped(program: Program, layout: Layout, tree: mut<Tree>): void {
    for (const id of layout.policies) {
        const type = new Id<TypeRow>(id);
        let policy = new Routine(id, armType(program, type));
        stepRelease(program, layout.releasing, type, new Reference(0), policy, null);
        tree.policies.add(move(policy));
    }
    for (const id of layout.containers) {
        const type = new Id<TypeRow>(id);
        const element = program.types.argument(type, program.types.kind(type).same(kindMap) ? 1 : 0);
        let step = new Routine(id, armType(program, type));
        step.element = element.position;
        tree.steps.add(move(step));
    }
    for (const type of layout.structs) {
        if (layout.releasing.group(type) === null) continue;
        let step = new Routine(type.position, armType(program, type));
        expand(program, layout.releasing, type, new Reference(0), step);
        tree.steps.add(move(step));
    }
}
