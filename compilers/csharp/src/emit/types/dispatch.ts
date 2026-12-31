import { replace } from "lang:storage";
import { dispatchInput } from "../../selection/runtime/executor.js";
import { DispatchRequest } from "../../layout/requirements.js";
import { internal } from "../../selection/diagnostic.js";
import { resultType, scalarInput } from "../../layout/loan.js";
import { optionalText } from "../../layout/union.js";
import { delivery } from "./interface.js";
import { type Alternatives, dispatchKey } from "../../layout/view.js";
import { Id } from "@base/identity/id";
import { Host } from "@program/targets/control/bodies";
import { rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Refusal } from "@program/targets/refusal";
import type { TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { Dispatch, type Tree } from "../../tree/tree.js";
import { parameter } from "../frame/bindings.js";

function signature(program: Program, layout: mut<Layout>, request: DispatchRequest): Dispatch | null {
    const index = request.type;
    const type = new Id<TypeRow>(index);
    let output = layout.select(program, program.types.resultType(type));
    if (output === null) {
        return null;
    }
    const access = program.types.resultBinding(type).access;
    output = resultType(output, access.read(), access.value(), request.descriptor);
    let row = new Dispatch(index, output);
    for (let i: uint32 = 0; i < program.types.parameterCount(type); i += 1) {
        const parameterType = program.types.parameterType(type, i);
        const parameterAccess = program.types.parameterAccess(type, i);
        const field = layout.select(program, parameterType);
        if (field === null) {
            return null;
        }
        const tag = optionalText(program, parameterType);
        if (tag !== null && parameterAccess.read()) {
            row.optionalTexts.set(i, tag);
        }
        const bits = scalarInput(field, program.types.resultBinding(type), false, i);
        row.inputs.push(parameter(field, parameterAccess, 0, bits));
    }
    return move(row);
}

export function dispatch(
    program: Program,
    layout: mut<Layout>,
    choices: Alternatives,
    tree: mut<Tree>,
): Refusal | null {
    let requests = replace(layout.requests.dispatches, []);
    const root = tree.root;
    if (root !== null) {
        const origin = choices.selected.body(root.body, new Host()).definition.site;
        requests.push(new DispatchRequest(root.rights.cancel, null, origin, false));
        requests.push(new DispatchRequest(root.rights.notify, null, origin, false));
    }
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
    let row = slot === null ? signature(program, layout, request) : delivery(program, layout, choices, request, slot);
    if (row === null) {
        return internal(slot === null ? "function value alternatives" : "interface delivery", request.site);
    }
    if (slot === null) {
        alternatives(layout, choices, row, id);
    }
    const key = dispatchKey(id, slot);
    if (layout.locations.containsKey(key)) {
        for (const index of layout.locations[key]) {
            row.kept.insert(index);
        }
    }
    const imported = slot === null && layout.requests.imported.contains(id);
    row.managed = choices.selected.facts.outside.gives(new Id<TypeRow>(id)) && (tree.hosts.containsKey(id) || imported);
    dispatchInput(program, choices.selected, layout.executor, row);
    tree.dispatches.push(move(row));
    return null;
}

function alternatives(layout: Layout, choices: Alternatives, row: mut<Dispatch>, targetType: uint32): void {
    if (choices.suppliers.containsKey(targetType)) {
        for (const id of choices.suppliers[targetType]) {
            row.adapters.push(id);
        }
    }
    if (choices.functions.containsKey(targetType)) {
        for (const target of choices.functions[targetType]) {
            if (layout.locals.containsKey(target)) {
                continue;
            }
            if (rowCount(choices.selected.body(target, new Host()).signature.captures) !== 0) {
                row.environments.insert(target);
            }
            row.targets.push(target);
        }
    }
}
