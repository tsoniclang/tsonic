import { IdList } from "@base/identity/list";
import type { DeliveryKey, InstanceId } from "@core/storage/key";
import type { mut, uint32 } from "@platform/core";
import { kindSlice } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { viewName } from "../../layout/view.js";
import { concat } from "../../platform/format.js";
import { moduleName } from "../../selection/modules.js";
import { functionName } from "../../selection/names.js";
import { Trait, TraitMethod } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import { type Forms, contentType, valueType } from "./typing.js";

function method(tree: mut<Tree>, forms: Forms, id: InstanceId): TraitMethod | null {
    const instance = forms.program.rows.instances.at(id);
    const signature = instance.signature;
    if (!signature.receiver || signature.inputs.count === 0 || instance.form.waits || instance.form.yields) return null;
    const receiver = forms.program.rows.inputs.at(forms.program.rows.pool.at(signature.inputs, 0));
    if (receiver.content.owned()) return null;
    let inputs = new IdList<Type>();
    for (let i: uint32 = 1; i < signature.inputs.count; i += 1) {
        const input = forms.program.rows.inputs.at(forms.program.rows.pool.at(signature.inputs, i));
        const type = contentType(tree, forms, input.type, input.content, true);
        if (type === null) return null;
        inputs.append(tree.types.add(type));
    }
    const result = contentType(tree, forms, signature.result, signature.content, false);
    if (result === null) return null;
    const home = concat("crate::", concat(moduleName(instance.module), "::"));
    const path = concat(home, functionName(id));
    const run = tree.types.run(inputs);
    return new TraitMethod(path, run, result, receiver.content.mutable(), instance.code.facts.fails);
}

// The shared delivery fixes the order and the closed implementations. The
// first one supplies the method signatures, including the receiver mode.
export function trait(tree: mut<Tree>, forms: Forms, id: TypeId, deliveries: IdList<DeliveryKey>): boolean {
    const layout = forms.program.rows.interfaceLayout(id);
    if (layout === null || layout.external !== null) return false;
    let declared = false;
    for (let i: uint32 = 0; i < deliveries.count(); i += 1) {
        const row = forms.program.rows.deliveries.at(deliveries.at(i));
        if (!row.seen.same(id)) continue;
        if (forms.program.types.kind(row.concrete).same(kindSlice)) return false;
        if (forms.layout.releasing.group(id) !== null) return false;
        const type = valueType(tree, forms, row.concrete);
        if (type === null) return false;
        let methods = new IdList<TraitMethod>();
        for (let j: uint32 = 0; j < row.functions.count; j += 1) {
            const entry = method(tree, forms, forms.program.rows.pool.at(row.functions, j));
            if (entry === null) return false;
            methods.append(tree.methods.add(entry));
        }
        const run = tree.methods.run(methods);
        if (!declared) tree.items.add(new Trait(viewName(id), null, run, false, forms.layout.releasing.throws(id)));
        declared = true;
        tree.items.add(new Trait(viewName(id), type, run, forms.layout.releasing.has(row.concrete), forms.layout.releasing.throws(row.concrete)));
    }
    if (!declared && layout.requirements.count === 0) {
        const empty = new IdList<TraitMethod>();
        const run = tree.methods.run(empty);
        tree.items.add(new Trait(viewName(id), null, run, false, forms.layout.releasing.throws(id)));
        return true;
    }
    return declared;
}
