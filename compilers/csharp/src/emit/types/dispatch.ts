import { internal } from "../../selection/diagnostic.js";
import { resultType, scalarInput } from "../../layout/loan.js";
import { optionalText } from "../../layout/union.js";
import { delivery } from "./interface.js";
import type { Alternatives } from "../../layout/view.js";
import { Id } from "@base/identity/id";
import { BodyList } from "@program/rows/body-list";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { siteOf, type Refusal } from "@program/targets/refusal";
import type { TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { type Expression, Invoke, View } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { Dispatch, type Tree } from "../../tree/tree.js";
import { parameter } from "../slots/variable.js";

function signature(program: Program, layout: mut<Layout>, index: uint32): Dispatch | null {
    const type = new Id<TypeRow>(index);
    let output = layout.select(program, program.types.resultType(type));
    if (output === null) {
        return null;
    }
    const access = program.types.resultBinding(type).access;
    output = resultType(output, access.read(), access.value(), false);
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
    let done = new Set<string>();
    for (const method of tree.methods) {
        for (const item of method.nodes) {
            if (!is<Assign>(item)) {
                continue;
            }
            const value: borrow<Expression> = item.value;
            if (is<View>(value) && value.own && !value.type.view) {
                layout.boxes.insert(value.concrete);
            }
            let targetType: uint32 = 0;
            let slot: uint32 | null = null;
            if (is<Invoke>(value) && !value.direct) {
                targetType = value.method;
                slot = value.slot;
            } else {
                continue;
            }
            const key = slot === null ? `D${targetType}` : `I${targetType}_${slot}`;
            if (done.contains(key)) {
                continue;
            }
            done.insert(key);
            let row =
                slot === null
                    ? signature(program, layout, targetType)
                    : delivery(program, layout, choices, targetType, slot);
            if (row === null) {
                const count = program.instances();
                const at =
                    method.method < count
                        ? program.instance(new Id<InstanceKey>(method.method)).origin
                        : program.closure(new Id<ClosureKey>(method.method - count)).origin;
                return internal(
                    slot === null ? "function value alternatives" : "interface delivery",
                    siteOf(program, at),
                );
            }
            if (slot === null) {
                alternatives(program, choices, row, targetType);
            }
            tree.dispatches.push(move(row));
        }
    }
    return providers(program, layout, choices, tree, done);
}

function providers(
    program: Program,
    layout: mut<Layout>,
    choices: Alternatives,
    tree: mut<Tree>,
    done: mut<Set<string>>,
): Refusal | null {
    let ids = new Set<uint32>();
    const root = tree.root;
    if (root !== null) {
        ids.insert(root.rights.cancel);
        ids.insert(root.rights.notify);
    }
    let imported = new Set<uint32>();
    for (const adapter of tree.adapters) {
        if (adapter.impossible) {
            continue;
        }
        const subscription = adapter.subscription;
        if (subscription !== null) {
            ids.insert(subscription.stop);
        } else {
            for (const input of adapter.inputs) {
                const id = input.callback;
                if (id === null) {
                    continue;
                }
                if (input.conversion !== "Method") {
                    ids.insert(id);
                } else if (done.insert(`I${id}_0`)) {
                    const method = delivery(program, layout, choices, id, 0);
                    if (method === null) {
                        return internal("callback delivery", null);
                    }
                    tree.dispatches.push(move(method));
                }
            }
        }
        for (const delegate of adapter.delegates) {
            imported.insert(delegate.id);
            for (const input of delegate.inputs) {
                const id = input.callback;
                if (id !== null) {
                    ids.insert(id);
                }
            }
        }
    }
    for (const id of ids) {
        if (!done.insert(`D${id}`)) {
            continue;
        }
        let call = signature(program, layout, id);
        if (call === null) {
            return internal("callback signature", null);
        }
        alternatives(program, choices, call, id);
        tree.dispatches.push(move(call));
    }
    for (let i: uint32 = 0; i < tree.dispatches.len(); i += 1) {
        const id = tree.dispatches[i].id;
        if (!choices.outside.gives(new Id<TypeRow>(id))) {
            continue;
        }
        if (tree.hosts.containsKey(id) || (tree.dispatches[i].slot === null && imported.contains(id))) {
            tree.dispatches[i].managed = true;
        }
    }
    return null;
}

function alternatives(program: Program, choices: Alternatives, row: mut<Dispatch>, targetType: uint32): void {
    const bodies: borrow<BodyList> = choices.bodies;
    if (choices.suppliers.containsKey(targetType)) {
        for (const id of choices.suppliers[targetType]) {
            row.adapters.push(id);
        }
    }
    if (choices.functions.containsKey(targetType)) {
        for (const target of choices.functions[targetType]) {
            if (choices.stack.contains(target)) {
                continue;
            }
            if (bodies.code(program, target).body.captures.count !== 0) {
                row.environments.insert(target);
            }
            row.targets.push(target);
        }
    }
}
