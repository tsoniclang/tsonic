// Part 5a. Keep hidden inputs separate from the positions of source arguments.
import { Id } from "@base/identity/id";
import { CaptureSlot, type Slot } from "@core/storage/slot";
import type { ExternalKey } from "@core/storage/key";
import type { Body } from "@core/bodies/body";
import type { TypeRow } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import type { Refusal } from "@program/targets/refusal";
import type { Layout } from "../../layout/layout.js";
import type { Publication } from "../../tree/publication.js";
import type { Tree } from "../../tree/tree.js";
import { internal } from "../diagnostic.js";

export function executorInputs(
    program: Program,
    selected: Selection,
    layout: mut<Layout>,
    tree: mut<Tree>,
    exports: mut<Publication[]>,
): Refusal | null {
    const id = selected.driver.executor;
    if (id === null) {
        return null;
    }
    const type = layout.select(program, id);
    if (type === null) {
        return internal("selected executor type", null);
    }
    for (let i: uint32 = 0; i < exports.len(); i += 1) {
        if (selected.needsExecutor(exports[i].id)) {
            exports[i].executor = type.keyword;
        }
    }
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        if (selected.needsExecutor(tree.methods[i].method)) {
            tree.methods[i].executor = type.keyword;
        }
    }
    for (let i: uint32 = 0; i < tree.policies.len(); i += 1) {
        if (selected.needsExecutorRelease(new Id<TypeRow>(tree.policies[i].method))) {
            tree.policies[i].executor = type.keyword;
        }
    }
    for (let i: uint32 = 0; i < tree.steps.len(); i += 1) {
        if (selected.needsExecutorRelease(new Id<TypeRow>(tree.steps[i].method))) {
            tree.steps[i].executor = type.keyword;
        }
    }
    for (let i: uint32 = 0; i < tree.environments.len(); i += 1) {
        const method = tree.environments[i].method;
        const body: borrow<Body> = selected.bodies.code(program, method).body;
        for (let j: uint32 = 0; j < body.slotCount(); j += 1) {
            const slot = body.slot(new Id<Slot>(j));
            if (is<CaptureSlot>(slot.role) && slot.content.owned() && selected.needsExecutorRelease(slot.type)) {
                tree.environments[i].executor = type.keyword;
                break;
            }
        }
    }
    for (let i: uint32 = 0; i < tree.adapters.len(); i += 1) {
        const key = new Id<ExternalKey>(tree.adapters[i].id);
        if (program.external(key).rules.effects.needsExecutor) {
            tree.adapters[i].executor = type.keyword;
        }
    }
    for (let i: uint32 = 0; i < tree.dispatches.len(); i += 1) {
        const callable = new Id<TypeRow>(tree.dispatches[i].id);
        const slot = tree.dispatches[i].slot;
        const needed =
            slot === null
                ? selected.needsExecutorValue(callable)
                : selected.needsExecutorRequirement(program.requirementAt(callable, slot));
        if (needed) {
            tree.dispatches[i].executor = type.keyword;
        }
    }
    return null;
}
