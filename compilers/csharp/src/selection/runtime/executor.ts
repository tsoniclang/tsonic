// Part 5a. Keep hidden inputs separate from the positions of source arguments.
import { Id } from "@base/identity/id";
import { rowAt, rowCount } from "@platform/list";
import type { ExternalKey } from "@core/storage/key";
import { Host } from "@program/targets/control/bodies";
import type { TypeRow } from "@types/rows/type-rows";
import type { ExternalRules } from "@source/external";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import type { Publication } from "../../tree/publication.js";
import type { Tree } from "../../tree/tree.js";

export function executorInputs(
    program: Program,
    selected: Selection,
    type: string,
    tree: mut<Tree>,
    exports: mut<Publication[]>,
): void {
    if (type.isEmpty()) {
        return;
    }
    const root = tree.root;
    const admission = root !== null && !root.executor.isEmpty();
    for (let i: uint32 = 0; i < exports.len(); i += 1) {
        const publishes = exports[i].waits || exports[i].result.needsFrame;
        if (selected.facts.needsExecutor(exports[i].id) || (publishes && admission)) {
            exports[i].executor = type;
        }
    }
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        if (selected.facts.needsExecutor(tree.methods[i].method)) {
            tree.methods[i].executor = type;
        }
    }
    for (let i: uint32 = 0; i < tree.policies.len(); i += 1) {
        if (selected.facts.needsExecutorRelease(new Id<TypeRow>(tree.policies[i].method))) {
            tree.policies[i].executor = type;
        }
    }
    for (let i: uint32 = 0; i < tree.unwind.len(); i += 1) {
        if (selected.facts.needsExecutorRelease(new Id<TypeRow>(tree.unwind[i].method))) {
            tree.unwind[i].executor = type;
        }
    }
    for (let i: uint32 = 0; i < tree.environments.len(); i += 1) {
        const method = tree.environments[i].method;
        const body = selected.body(method, new Host());
        for (let j: uint32 = 0; j < rowCount(body.signature.captures); j += 1) {
            const slot = body.binding(rowAt(body.signature.captures, j));
            if (slot.mode.owned() && selected.facts.needsExecutorRelease(slot.type)) {
                tree.environments[i].executor = type;
                break;
            }
        }
    }
    let callbacks = new Set<uint32>();
    for (let i: uint32 = 0; i < tree.dispatches.len(); i += 1) {
        const callable = new Id<TypeRow>(tree.dispatches[i].id);
        const slot = tree.dispatches[i].slot;
        const needed =
            slot === null
                ? selected.facts.needsExecutorValue(callable)
                : selected.facts.needsExecutorRequirement(program.requirementAt(callable, slot));
        if (needed) {
            tree.dispatches[i].executor = type;
            if (slot === null || slot === 0) {
                callbacks.insert(callable.position);
            }
        }
    }
    for (let i: uint32 = 0; i < tree.adapters.len(); i += 1) {
        const key = new Id<ExternalKey>(tree.adapters[i].id);
        const rules: borrow<ExternalRules> = program.external(key).rules;
        tree.adapters[i].nativeCaller = rules.effects.needsExecutor;
        let needed = rules.effects.needsExecutor;
        // A provider may call a demanding delegate without taking an
        // executor itself. Only ordinary entry closes over this caller.
        for (let j: uint32 = 0; j < tree.adapters[i].inputs.len(); j += 1) {
            const callback = tree.adapters[i].inputs[j].callback;
            if (callback === null || tree.adapters[i].access === "runtime") {
                continue;
            }
            const entry = rules.input(j).executor;
            if (entry !== null && !entry.fresh) {
                tree.adapters[i].inputs[j].entry = type;
            } else if (entry === null && callbacks.contains(callback)) {
                needed = true;
            }
        }
        if (needed) {
            tree.adapters[i].executor = type;
        }
    }
}
