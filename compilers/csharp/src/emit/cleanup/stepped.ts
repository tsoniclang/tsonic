import type { Runtime } from "../../tree/catalog.js";
import { rowAt, rowCount } from "@platform/list";
import { Type } from "../../tree/type.js";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { armType } from "../../layout/typing.js";
import { Reference } from "../../tree/expression.js";
import { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";
import { EndStack, expand, stepRelease } from "./step.js";

// The end of an arrow ends its captures, the last one first.
export function environmentEnd(layout: mut<Layout>, arrow: Routine): Routine | null {
    const steps = new EndStack(layout.shapes, layout.releasing);
    const body = layout.shapes.body(arrow.method);
    let end = new Routine(arrow.method, new Type(arrow.base));
    for (const slot of arrow.captures) {
        end.variables.push(arrow.variables[slot]);
    }
    let i = rowCount(body.signature.captures);
    while (i !== 0) {
        i -= 1;
        const field = body.binding(rowAt(body.signature.captures, i));
        if (!field.mode.owned() || !layout.releasing.has(field.type)) {
            continue;
        }
        if (layout.shapes.selected.facts.needsExecutorRelease(field.type)) {
            end.executor = layout.executor;
        }
        if (layout.releasing.throws(field.type)) {
            end.collecting = true;
        }
        stepRelease(steps, field.type, new Reference(i), end, layout.releasing.group(field.type));
    }
    if (end.statements.len() === 0) {
        return null;
    }
    return move(end);
}

export function stepped(program: Program, layout: Layout, tree: mut<Tree>, used: mut<Runtime>): void {
    const steps = new EndStack(layout.shapes, layout.releasing);
    let queue: uint32[] = [];
    for (const id of layout.policies) {
        queue.push(id);
    }
    for (const id of layout.containers) {
        const type = new Id<TypeRow>(id);
        const element = program.types.argument(type, 0);
        let step = new Routine(id, armType(layout.shapes, type));
        step.authored = layout.shapes.table.endNames[id];
        if (!step.result.emptyArray) {
            step.element = element.position;
            const item = armType(layout.shapes, element);
            step.elementBinding = item.binding && !item.callable;
            step.elementCallable = item.callable;
        }
        if (layout.shapes.selected.facts.needsExecutorRelease(type)) {
            step.executor = layout.executor;
        }
        for (const child of step.endPolicies) {
            queue.push(child);
        }
        used.pending = true;
        tree.unwind.push(move(step));
    }
    let actions = new Set<uint32>();
    for (const type of layout.structs) {
        if (layout.releasing.group(type) !== null && layout.shapes.table.generics.number(type) === null) {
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
        step.authored = layout.shapes.table.endNames[id];
        step.collecting = layout.releasing.throws(type);
        expand(steps, type, new Reference(0), step, false);
        if (layout.shapes.selected.facts.needsExecutorRelease(type)) {
            step.executor = layout.executor;
        }
        for (const child of step.endPolicies) {
            queue.push(child);
        }
        used.pending = true;
        tree.unwind.push(move(step));
    }
    policies(layout, tree, used, queue);
}

// A whole end may name other whole ends. Only requested types enter
// the queue. Recursive groups still enter through their pending action.
function policies(layout: Layout, tree: mut<Tree>, used: mut<Runtime>, queue: mut<uint32[]>): void {
    let seen = new Set<uint32>();
    const steps = new EndStack(layout.shapes, layout.releasing);
    for (let i: uint32 = 0; i < queue.len(); i += 1) {
        const id = queue[i];
        if (!seen.insert(id)) {
            continue;
        }
        const type = new Id<TypeRow>(id);
        // A generic struct has its end itself.
        if (layout.shapes.table.generics.number(type) !== null) {
            continue;
        }
        let policy = new Routine(id, armType(layout.shapes, type));
        policy.authored = layout.shapes.table.endNames[id];
        policy.collecting = layout.releasing.throws(type);
        if (layout.shapes.selected.facts.needsExecutorRelease(type)) {
            policy.executor = layout.executor;
        }
        if (layout.releasing.group(type) === null) {
            expand(steps, type, new Reference(0), policy, true);
        } else {
            stepRelease(steps, type, new Reference(0), policy, null);
        }
        for (const child of policy.endPolicies) {
            if (!seen.contains(child)) {
                queue.push(child);
            }
        }
        used.policies = true;
        used.type(policy.result);
        tree.policies.push(move(policy));
    }
}
