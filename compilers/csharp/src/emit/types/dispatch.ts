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
import { type Expression, Invoke, TextCall, View } from "../../tree/expression.js";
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
    output = resultType(output, access.read(), access.value());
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
        row.inputs.add(parameter(field, parameterAccess, 0, bits));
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
                layout.boxes.add(value.concrete);
            }
            let targetType: uint32 = 0;
            let slot: uint32 | null = null;
            if (is<Invoke>(value) && !value.direct) {
                targetType = value.method;
                slot = value.slot;
            } else if (is<TextCall>(value) && value.callback !== null) {
                targetType = value.callback;
            } else {
                continue;
            }
            const key = slot === null ? `D${targetType}` : `I${targetType}_${slot}`;
            if (done.has(key)) {
                continue;
            }
            done.add(key);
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
            tree.dispatches.add(move(row));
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
    let imported = new Set<uint32>();
    for (const adapter of tree.adapters) {
        if (adapter.impossible) {
            continue;
        }
        for (const input of adapter.inputs) {
            const id = input.callback;
            if (id === null) {
                continue;
            }
            if (input.conversion !== "Method") {
                ids.add(id);
            } else if (done.add(`I${id}_0`)) {
                const method = delivery(program, layout, choices, id, 0);
                if (method === null) {
                    return internal("callback delivery", null);
                }
                tree.dispatches.add(move(method));
            }
        }
        for (const delegate of adapter.delegates) {
            imported.add(delegate.id);
            for (const input of delegate.inputs) {
                const id = input.callback;
                if (id !== null) {
                    ids.add(id);
                }
            }
        }
    }
    for (const id of ids) {
        if (!done.add(`D${id}`)) {
            continue;
        }
        let call = signature(program, layout, id);
        if (call === null) {
            return internal("callback signature", null);
        }
        alternatives(program, choices, call, id);
        tree.dispatches.add(move(call));
    }
    for (let i: uint32 = 0; i < tree.dispatches.count; i += 1) {
        const id = tree.dispatches[i].id;
        if (!choices.outside.gives(new Id<TypeRow>(id))) {
            continue;
        }
        if (tree.hosts.has(id) || (tree.dispatches[i].slot === null && imported.has(id))) {
            tree.dispatches[i].managed = true;
        }
    }
    return null;
}

function alternatives(program: Program, choices: Alternatives, row: mut<Dispatch>, targetType: uint32): void {
    const bodies: borrow<BodyList> = choices.bodies;
    if (choices.suppliers.has(targetType)) {
        for (const id of choices.suppliers[targetType]) {
            row.adapters.add(id);
        }
    }
    if (choices.functions.has(targetType)) {
        for (const target of choices.functions[targetType]) {
            if (choices.stack.has(target)) {
                continue;
            }
            if (bodies.code(program, target).body.captures.count !== 0) {
                row.environments.add(target);
            }
            row.targets.add(target);
        }
    }
}
