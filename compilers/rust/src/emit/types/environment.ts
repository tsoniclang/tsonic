import { Host, type Binding } from "@program/targets/control/bodies";
import { rowAt, rowCount } from "@platform/list";
import { job } from "../releases/work.js";
import { localField } from "../../layout/class.js";
import type { Releasing } from "@program/targets/releasing";
import { IdList } from "@base/identity/list";
import type { ClosureId } from "@core/storage/key";
import type { borrow, mut, uint32 } from "@platform/core";
import { concat } from "../../platform/format.js";
import { environmentName } from "../../layout/environment.js";
import { Receiver, Field } from "../../tree/expression.js";
import { CopyForm, Struct, StructForm, Cleanup } from "../../tree/item.js";
import { Defer, Attempt, Destroy, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import { contentType, type Forms } from "./typing.js";

function capture(forms: Forms, id: ClosureId, index: uint32): borrow<Binding, forms> {
    const position = forms.layout.selection.facts.bodies.closure(id);
    const selected = forms.layout.selection.body(position, new Host());
    return selected.binding(rowAt(selected.signature.captures, index));
}
function captureType(tree: mut<Tree>, forms: Forms, id: ClosureId, index: uint32): Type | null {
    const position = forms.layout.selection.facts.bodies.closure(id);
    const slot = capture(forms, id, index);
    const scoped = forms.layout.environments.lifetime(position, true);
    const type = contentType(tree, forms, slot.type, slot.mode, scoped);
    if (!scoped || type === null || (type.name !== "&" && type.name !== "&mut")) {
        return type;
    }
    return new Type(type.name === "&" ? "&'a" : "&'a mut", type.inner, null, null);
}

export function environment(tree: mut<Tree>, forms: Forms, id: ClosureId): boolean {
    const count = rowCount(
        forms.layout.selection.body(forms.layout.selection.facts.bodies.closure(id), new Host()).signature.captures,
    );
    let fields = new IdList<Type>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const type = captureType(tree, forms, id, i);
        if (type === null) {
            return false;
        }
        fields.append(tree.types.add(type));
    }
    let actions = new IdList<Statement>();
    const arrow = forms.program.closure(id).type;
    const group = forms.layout.releasing.group(arrow);
    const recursive = group !== null;
    const caller = forms.layout.releaseExecutor(arrow);
    const receiver = tree.expressions.add(new Receiver(false));
    for (let i = count; i !== 0; i -= 1) {
        // A step stack reverses its actions, so enqueue in capture order.
        const index = recursive ? count - i : i - 1;
        const slot = capture(forms, id, index);
        if (!slot.mode.owned()) {
            continue;
        }
        const executor = forms.layout.releaseExecutor(slot.type) !== null;
        if (group !== null) {
            const plan: borrow<Releasing> = forms.layout.releasing;
            const child = plan.group(slot.type);
            const action =
                child !== null && child === group
                    ? "visit"
                    : plan.throws(slot.type)
                      ? "attempt"
                      : plan.has(slot.type)
                        ? "release"
                        : "native";
            const queue = tree.queues.group(group, caller);
            const method =
                executor && action !== "visit" ? (plan.throws(slot.type) ? "attempt_with" : "release_with") : action;
            const type = tree.types.at(fields.at(index));
            const item = job(tree, queue, type, method);
            actions.append(tree.addStatement(new Defer(localField(index), item), false));
            continue;
        }
        if (!forms.layout.releasing.has(slot.type)) {
            continue;
        }
        const field = tree.expressions.add(new Field(receiver, localField(index)));
        actions.append(
            tree.addStatement(
                forms.layout.releasing.throws(slot.type)
                    ? new Attempt(field, false, executor)
                    : new Destroy(field, false, executor),
                false,
            ),
        );
    }
    const run = tree.types.run(fields);
    const block = tree.block(actions);
    const body = forms.layout.selection.facts.bodies.closure(id);
    let form = new StructForm(new CopyForm(false, false), false, null, false, null);
    form.lifetime = forms.layout.environments.lifetime(body, true);
    const independent = forms.layout.environments.independent(arrow, body);
    let end = new Cleanup(block, true, recursive, false, independent ? null : forms.layout.releaseExecutor(arrow));
    end.group = group;
    const name = environmentName(id);
    tree.usage.name(concat("crate::tsonic_types::", name));
    tree.items.add(new Struct(name, run, form, end, null));
    return true;
}
