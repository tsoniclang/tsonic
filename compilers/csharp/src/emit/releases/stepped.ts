import type { Body } from "@core/bodies/body";
import { BodyList } from "@program/rows/body-list";
import type { Slot } from "@core/storage/slot";
import { Type } from "../../tree/type.js";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { armType } from "../../layout/shape.js";
import { Member, Reference } from "../../tree/expression.js";
import { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";
import { Steps, expand, stepRelease } from "./step.js";

export function stepped(program: Program, layout: Layout, tree: mut<Tree>, consuming: Set<uint32>): void {
    const bodies: borrow<BodyList> = layout.shapes.selected.bodies;
    const steps = new Steps(layout.shapes, layout.releasing);
    for (let index: uint32 = 0; index < tree.methods.len(); index += 1) {
        const row: borrow<Routine> = tree.methods[index];
        if (row.captures.len() === 0) {
            continue;
        }
        const body: borrow<Body> = bodies.code(program, row.method).body;
        let end = new Routine(row.method, new Type(`E${row.method}`));
        let i = row.captures.len();
        while (i !== 0) {
            i -= 1;
            const field = body.slot(new Id<Slot>(row.captures[i]));
            if (!field.content.owned() || !layout.releasing.has(field.type)) {
                continue;
            }
            if (layout.releasing.throws(field.type)) {
                end.collecting = true;
            }
            let place = new Reference(0);
            place.fields.push(new Member("f", i));
            stepRelease(steps, field.type, place, end, layout.releasing.group(field.type));
        }
        if (end.nodes.len() === 0) {
            continue;
        }
        end.consumesEnvironment = consuming.contains(row.method);
        tree.methods[index].consumesEnvironment = end.consumesEnvironment;
        tree.environments.push(move(end));
    }
    for (const id of layout.containers) {
        const type = new Id<TypeRow>(id);
        const element = program.types.argument(type, 0);
        let step = new Routine(id, armType(layout.shapes, type));
        if (!step.result.emptyArray) {
            step.element = element.position;
            step.elementBinding = armType(layout.shapes, element).keyword === "global::Tsonic.Runtime.Binding";
        }
        tree.steps.push(move(step));
    }
    let actions = new Set<uint32>();
    for (const type of layout.structs) {
        if (layout.releasing.group(type) !== null) {
            actions.insert(type.position);
        }
    }
    // Lists and arrays can themselves implement Indexed. They have no
    // generated record declaration to discover the box through.
    for (const id of layout.boxes) {
        if (!layout.containers.contains(id)) {
            actions.insert(id);
        }
    }
    for (const id of actions) {
        const type = new Id<TypeRow>(id);
        let step = new Routine(type.position, armType(layout.shapes, type));
        step.collecting = layout.releasing.throws(type);
        expand(steps, type, new Reference(0), step);
        tree.steps.push(move(step));
    }
    policies(layout, tree);
}

// A whole end may name other whole ends. Only requested types enter
// the queue. Recursive groups still enter through their pending action.
function policies(layout: Layout, tree: mut<Tree>): void {
    let seen = new Set<uint32>();
    let queue: uint32[] = [];
    for (const id of layout.policies) {
        if (seen.insert(id)) {
            queue.push(id);
        }
    }
    for (const row of tree.methods) {
        for (const id of row.endPolicies) {
            if (seen.insert(id)) {
                queue.push(id);
            }
        }
    }
    for (const row of tree.environments) {
        for (const id of row.endPolicies) {
            if (seen.insert(id)) {
                queue.push(id);
            }
        }
    }
    for (const row of tree.steps) {
        for (const id of row.endPolicies) {
            if (seen.insert(id)) {
                queue.push(id);
            }
        }
    }
    const steps = new Steps(layout.shapes, layout.releasing);
    for (let i: uint32 = 0; i < queue.len(); i += 1) {
        const id = queue[i];
        const type = new Id<TypeRow>(id);
        let policy = new Routine(id, armType(layout.shapes, type));
        policy.collecting = layout.releasing.throws(type);
        if (layout.releasing.group(type) === null) {
            expand(steps, type, new Reference(0), policy);
        } else {
            stepRelease(steps, type, new Reference(0), policy, null);
        }
        for (const child of policy.endPolicies) {
            if (seen.insert(child)) {
                queue.push(child);
            }
        }
        tree.policies.push(move(policy));
    }
}
