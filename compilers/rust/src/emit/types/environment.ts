import { job } from "../releases/work.js";
import { localField } from "../../layout/class.js";
import type { Releasing } from "@program/targets/releasing";
import { IdList } from "@base/identity/list";
import type { ClosureId } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import type { Body } from "@core/bodies/body";
import type { borrow, mut, uint32 } from "@platform/core";
import { environmentName } from "../../layout/environment.js";
import { Receiver, Field } from "../../tree/expression.js";
import { CopyForm, Struct, StructForm, Cleanup } from "../../tree/item.js";
import { Defer, Attempt, Destroy, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import { contentType, type Forms } from "./typing.js";

function capture(forms: Forms, id: ClosureId, index: uint32): Slot {
    const body: borrow<Body> = forms.program.closure(id).code.body;
    return body.slot(body.at(body.captures, index));
}

function captureType(tree: mut<Tree>, forms: Forms, id: ClosureId, index: uint32): Type | null {
    const body: borrow<Body> = forms.program.closure(id).code.body;
    const position = forms.layout.selection.bodies.closure(id);
    const key = body.at(body.captures, index);
    const slot = body.slot(key);
    if (forms.layout.environments.job(position, key.position)) {
        const job = new Type("tsonic_runtime::scope::Job<'a>", null, null, null);
        if (slot.content.owned()) {
            return job;
        }
        return new Type(slot.content.mutable() ? "&'a mut" : "&'a", tree.types.add(job), null, null);
    }
    const scoped = forms.layout.environments.lifetime(position, true);
    const type = contentType(tree, forms, slot.type, slot.content, scoped);
    if (!scoped || type === null || (type.name !== "&" && type.name !== "&mut")) {
        return type;
    }
    return new Type(type.name === "&" ? "&'a" : "&'a mut", type.inner, null, null);
}

export function environment(tree: mut<Tree>, forms: Forms, id: ClosureId): boolean {
    const count = forms.program.closure(id).code.body.captures.count;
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
        if (!slot.content.owned()) {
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
            actions.append(tree.addStatement(new Defer(localField(index), item)));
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
            ),
        );
    }
    const run = tree.types.run(fields);
    const block = tree.block(actions);
    const body = forms.layout.selection.bodies.closure(id);
    let form = new StructForm(new CopyForm(false, false), false, null, false, null);
    form.lifetime = forms.layout.environments.lifetime(body, true);
    const independent = forms.layout.environments.independent(arrow, body);
    let end =
        !recursive && forms.layout.environments.nativeEnd(body)
            ? null
            : new Cleanup(block, true, recursive, false, independent ? null : forms.layout.releaseExecutor(arrow));
    if (end !== null) {
        end.group = group;
    }
    tree.items.add(new Struct(environmentName(id), run, form, end, null));
    return true;
}
