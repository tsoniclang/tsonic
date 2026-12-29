import { executorReference, valueExecutor } from "../../layout/driver.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { PairIndex } from "@base/identity/pair-index";
import type { borrow, mut, uint32 } from "@platform/core";
import { readPassing, mutablePassing, ownedPassing, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { lends } from "../../layout/origins.js";
import { arrowName, supplierTag, arrowPath } from "../../selection/names.js";
import { Arrow, Supplier } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import { contentType, type Forms } from "./typing.js";

export function arrow(tree: mut<Tree>, forms: Forms, id: TypeId): boolean {
    let inputs = new IdList<Type>();
    for (let i: uint32 = 0; i < forms.program.types.parameterCount(id); i += 1) {
        const input = forms.program.types.parameterType(id, i);
        const access = forms.program.types.parameterAccess(id, i);
        const type = contentType(tree, forms, input, access, !lends(forms.program.types.resultBinding(id), false, i));
        if (type === null) {
            return false;
        }
        inputs.append(tree.types.add(type));
    }
    if (valueExecutor(forms.layout.selection, id)) {
        const executor = executorReference(tree, forms.layout);
        if (executor === null) {
            return false;
        }
        inputs.append(tree.types.add(executor));
    }
    const access = forms.program.types.resultBinding(id).access;
    const mode = access.read() ? readPassing : access.mutable() ? mutablePassing : ownedPassing;
    const result = contentType(tree, forms, forms.program.types.resultType(id), mode, false);
    if (result === null) {
        return false;
    }
    const run = tree.types.run(inputs);
    const form = forms.layout.arrow(forms.program, id);
    const group = form.group;
    if (group !== null) {
        tree.queues.group(group, form.executor);
    }
    let suppliers = new IdList<Supplier>();
    const pairs: borrow<PairIndex> = forms.layout.environments.suppliers;
    for (let i: uint32 = 0; i < pairs.count(); i += 1) {
        if (pairs.leftAt(i) !== id.position || form.pointer) {
            continue;
        }
        const from = new Id<TypeRow>(pairs.rightAt(i));
        const source = forms.layout.arrow(forms.program, from);
        tree.usage.name(arrowPath(from));
        tree.usage.invoke(arrowPath(from));
        const base = forms.program.types.parameterCount(from);
        const count: uint32 = valueExecutor(forms.layout.selection, from) ? base + 1 : base;
        if (count > run.count) {
            return false;
        }
        suppliers.append(tree.suppliers.add(new Supplier(arrowName(from), supplierTag(from), source, count)));
    }
    const cases = tree.suppliers.run(suppliers);
    tree.items.add(new Arrow(arrowName(id), run, result, form, cases));
    return true;
}
