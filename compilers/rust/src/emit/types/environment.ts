import { type EndWork, ReleaseWork, NativeWork, VisitWork } from "../../tree/work.js";
import { Host } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/publication/select";
import type { Input } from "@core/storage/signature";
import { rowAt, rowCount } from "@platform/list";
import { job } from "../releases/work.js";
import { localField } from "../../layout/class.js";
import type { Releasing } from "@program/targets/releasing";
import { IdList } from "@base/identity/list";
import type { ClosureId } from "@core/storage/key";
import type { borrow, mut, uint32 } from "@platform/core";
import { concat, decimal } from "../../platform/format.js";
import { environmentName } from "../../layout/environment.js";
import { Field, Receiver } from "../../tree/expression.js";
import { Cleanup, CopyForm, FieldWord, Struct, TypeEnd, StructForm } from "../../tree/item.js";
import { Attempt, Defer, Destroy, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import { type Forms, contentType } from "./typing.js";

export function captureSlot(selection: Selection, id: ClosureId, index: uint32): boolean {
    const body = selection.body(selection.facts.bodies.closure(id), new Host());
    const binding = rowAt(body.signature.captures, index);
    return body.binding(binding).storage.movesOutOfCapture;
}

function capture(forms: Forms, id: ClosureId, index: uint32): Input {
    return rowAt(forms.layout.selection.environment(id), index);
}
function captureType(tree: mut<Tree>, forms: Forms, id: ClosureId, index: uint32): Type | null {
    const position = forms.layout.selection.facts.bodies.closure(id);
    const slot = capture(forms, id, index);
    const scoped = forms.layout.environments.lifetime(position, true);
    const type = contentType(tree, forms, slot.type, slot.content, scoped);
    if (!scoped || type === null || (type.name !== "&" && type.name !== "&mut")) {
        return type;
    }
    return new Type(type.name === "&" ? "&'a" : "&'a mut", type.inner, null, null);
}

export function captureName(forms: Forms, id: ClosureId, index: uint32): string {
    const arrow = forms.program.closure(id).type;
    if (forms.layout.environments.storageOnly(arrow, id)) {
        const slot = capture(forms, id, index);
        if (
            !slot.content.owned() ||
            (forms.layout.stepGroup(arrow) === null && !forms.layout.releasing.has(slot.type))
        ) {
            return concat("_held", decimal(index));
        }
    }
    return localField(index);
}

export function environment(tree: mut<Tree>, forms: Forms, id: ClosureId): boolean {
    const count = rowCount(forms.layout.selection.environment(id));
    let fields = new IdList<Type>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const type = captureType(tree, forms, id, i);
        if (type === null) {
            return false;
        }
        const word = captureName(forms, id, i);
        tree.fields.add(new FieldWord(word, null));
        const native = tree.types.add(type);
        if (captureSlot(forms.layout.selection, id, i)) {
            fields.append(tree.types.add(new Type("Option", native, null, null)));
        } else {
            fields.append(native);
        }
    }
    const words = tree.fields.count() - count;
    let actions = new IdList<Statement>();
    const arrow = forms.program.closure(id).type;
    const group = forms.layout.stepGroup(arrow);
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
        const fieldName: string = tree.fields.row(words + index).name;
        const executor = forms.layout.releaseExecutor(slot.type) !== null;
        if (group !== null) {
            const plan: borrow<Releasing> = forms.layout.releasing;
            const child = forms.layout.stepGroup(slot.type);
            const method: EndWork =
                child !== null && child === group
                    ? new VisitWork()
                    : plan.has(slot.type)
                      ? new ReleaseWork(plan.throws(slot.type), executor)
                      : new NativeWork();
            const queue = tree.queues.group(group, caller);
            const type = tree.types.at(fields.at(index));
            const item = job(tree, queue, type, method);
            actions.append(tree.addStatement(new Defer(fieldName, item), 0));
            continue;
        }
        if (!forms.layout.releasing.has(slot.type)) {
            continue;
        }
        const field = tree.expressions.add(new Field(receiver, fieldName));
        actions.append(
            tree.addStatement(
                forms.layout.releasing.throws(slot.type)
                    ? new Attempt(field, false, executor)
                    : new Destroy(field, false, executor),
                0,
            ),
        );
    }
    const run = tree.types.run(fields);
    const block = tree.block(actions);
    const body = forms.layout.selection.facts.bodies.closure(id);
    let form = new StructForm(new CopyForm(false, false), false, null, false, words);
    form.lifetimes = forms.layout.environments.lifetime(body, true) ? 1 : 0;
    const independent = forms.layout.environments.independent(arrow, body);
    let end = new Cleanup(block, true, recursive, false, independent ? null : forms.layout.releaseExecutor(arrow));
    end.group = group;
    end.certain = forms.layout.ends(arrow) && !forms.layout.releasing.throws(arrow);
    const name = environmentName(id);
    tree.usage.name(concat("crate::tsonic_types::", name));
    const row = new Struct(name, run, form, null);
    tree.items.add(row);
    tree.items.add(new TypeEnd(row.name, row.form.lifetimes, row.parameters, end));
    return true;
}
