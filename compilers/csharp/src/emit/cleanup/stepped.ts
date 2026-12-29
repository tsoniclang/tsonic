import type { Runtime } from "../../tree/catalog.js";
import { Host } from "@program/targets/control/bodies";
import { rowAt } from "@platform/list";
import { Type } from "../../tree/type.js";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { armType } from "../../layout/shape.js";
import { Member, Reference } from "../../tree/expression.js";
import { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";
import { EndStack, expand, stepRelease } from "./step.js";

export function stepped(program: Program, layout: Layout, tree: mut<Tree>, consuming: Set<uint32>, used: mut<Runtime>): void {
    const steps = new EndStack(layout.shapes, layout.releasing);
    for (let index: uint32 = 0; index < tree.methods.len(); index += 1) {
        const row: borrow<Routine> = tree.methods[index];
        if (row.captures.len() === 0) {
            continue;
        }
        const body = layout.shapes.selected.body(row.method, new Host());
        let end = new Routine(row.method, new Type(`E${row.method}`));
        let i = row.captures.len();
        while (i !== 0) {
            i -= 1;
            const field = body.binding(rowAt(body.signature.captures, i));
            if (!field.mode.owned() || !layout.releasing.has(field.type)) {
                continue;
            }
            if (layout.releasing.throws(field.type)) {
                end.collecting = true;
            }
            let place = new Reference(0);
            place.fields.push(new Member("f", i));
            stepRelease(steps, field.type, place, end, layout.releasing.group(field.type));
        }
        if (end.statements.len() === 0) {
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
        used.pending = true;
        tree.unwind.push(move(step));
    }
    let actions = new Set<uint32>();
    for (const type of layout.structs) {
        if (layout.releasing.group(type) !== null) {
            actions.insert(type.position);
        }
    }
    // Lists and arrays can themselves implement Indexed. They have no
    // generated record declaration to discover the box through.
    for (const id of layout.requests.boxes) {
        if (!layout.containers.contains(id)) {
            actions.insert(id);
        }
    }
    for (const id of actions) {
        const type = new Id<TypeRow>(id);
        let step = new Routine(type.position, armType(layout.shapes, type));
        step.collecting = layout.releasing.throws(type);
        expand(steps, type, new Reference(0), step);
        used.pending = true;
        tree.unwind.push(move(step));
    }
    policies(layout, tree, used);
}

// A whole end may name other whole ends. Only requested types enter
// the queue. Recursive groups still enter through their pending action.
function policies(layout: Layout, tree: mut<Tree>, used: mut<Runtime>): void {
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
    for (const row of tree.unwind) {
        for (const id of row.endPolicies) {
            if (seen.insert(id)) {
                queue.push(id);
            }
        }
    }
    const steps = new EndStack(layout.shapes, layout.releasing);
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
        used.policies = true;
        used.type(policy.result);
        tree.policies.push(move(policy));
    }
}
