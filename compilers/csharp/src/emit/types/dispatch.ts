import { replace } from "lang:storage";
import { dispatchInput } from "../../selection/runtime/executor.js";
import { DispatchRequest } from "../../layout/requirements.js";
import { internal } from "../../selection/diagnostic.js";
import { delivery } from "./interface.js";
import { type Alternatives, dispatchKey } from "../../layout/view.js";
import { Id } from "@base/identity/id";
import type { Program } from "@program/rows/program";
import type { Refusal } from "@program/targets/refusal";
import type { TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import type { Tree } from "../../tree/tree.js";

export function dispatch(
    program: Program,
    layout: mut<Layout>,
    choices: Alternatives,
    tree: mut<Tree>,
): Refusal | null {
    let requests = replace(layout.requests.dispatches, []);
    for (const provider of layout.requests.callbacks) {
        requests.push(new DispatchRequest(provider.type, provider.slot, provider.site, provider.descriptor));
    }
    let done = new Set<string>();
    for (const request of requests) {
        const slot = request.slot;
        const key = dispatchKey(request.type, slot);
        if (!done.insert(key)) {
            continue;
        }
        const issue = publish(program, layout, choices, tree, request);
        if (issue !== null) {
            return issue;
        }
    }
    return null;
}

function publish(
    program: Program,
    layout: mut<Layout>,
    choices: Alternatives,
    tree: mut<Tree>,
    request: DispatchRequest,
): Refusal | null {
    const id = request.type;
    const slot = request.slot;
    let row = delivery(program, layout, choices, request, slot);
    if (row === null) {
        return internal("interface delivery", request.site);
    }
    const key = dispatchKey(id, slot);
    if (layout.locations.containsKey(key)) {
        for (const index of layout.locations[key]) {
            row.kept.insert(index);
        }
    }
    row.managed = choices.selected.facts.outside.gives(new Id<TypeRow>(id)) && tree.hosts.containsKey(id);
    dispatchInput(program, choices.selected, layout.executor, row);
    tree.dispatches.push(move(row));
    return null;
}
