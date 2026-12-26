import type { Body } from "@core/bodies/body";
import { BodyList } from "@program/rows/body-list";
import type { Slot } from "@core/storage/slot";
import { Type } from "../../tree/type.js";
import { kindMap } from "@types/domains/domains";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { armType } from "../../layout/shape.js";
import { ReleaseValue } from "../../tree/statement.js";
import { Member, Reference } from "../../tree/expression.js";
import { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";
import { Steps, expand, stepRelease } from "./step.js";

export function stepped(program: Program, layout: Layout, tree: mut<Tree>): void {
    const bodies = new BodyList(program);
    const steps = new Steps(program, layout.releasing);
    for (const row of tree.methods) {
        if (row.captures.count === 0) continue;
        const body: borrow<Body> = bodies.code(program, row.method).body;
        let end = new Routine(row.method, new Type(`E${row.method}`));
        let i = row.captures.count;
        while (i !== 0) {
            i -= 1;
            const field = body.rows.slots.at(new Id<Slot>(row.captures[i]));
            if (row.slots[row.captures[i]].type.keyword === "Fault") {
                let root = new Reference(0);
                root.fields.add(new Member("f", i));
                end.statements.add(new ReleaseValue(move(root), null, true));
                continue;
            }
            if (!field.content.owned() || !layout.releasing.has(field.type)) continue;
            if (layout.releasing.throws(field.type)) end.collecting = true;
            let place = new Reference(0);
            place.fields.add(new Member("f", i));
            stepRelease(steps, field.type, place, end, layout.releasing.group(field.type));
        }
        tree.environments.add(move(end));
    }
    for (const id of layout.policies) {
        const type = new Id<TypeRow>(id);
        let policy = new Routine(id, armType(program, type));
        policy.collecting = layout.releasing.throws(type);
        stepRelease(steps, type, new Reference(0), policy, null);
        tree.policies.add(move(policy));
    }
    for (const id of layout.containers) {
        const type = new Id<TypeRow>(id);
        const element = program.types.argument(type, program.types.kind(type).same(kindMap) ? 1 : 0);
        let step = new Routine(id, armType(program, type));
        step.element = element.position;
        step.elementBinding = armType(program, element).keyword === "Binding";
        tree.steps.add(move(step));
    }
    let actions = new Set<uint32>();
    for (const type of layout.structs) {
        if (layout.releasing.group(type) !== null) actions.add(type.position);
    }
    // Lists and arrays can themselves implement Indexed. They have no
    // generated record declaration to discover the box through.
    for (const id of layout.boxes) if (!layout.containers.has(id)) actions.add(id);
    for (const id of actions) {
        const type = new Id<TypeRow>(id);
        let step = new Routine(type.position, armType(program, type));
        step.collecting = layout.releasing.throws(type);
        expand(steps, type, new Reference(0), step);
        tree.steps.add(move(step));
    }
}
