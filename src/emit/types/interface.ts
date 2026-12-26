import { invocationEffect } from "../adapters/plain.js";
import type { Releasing } from "@program/targets/releasing";
import type { CallSignature } from "@core/storage/signature";
import { IdList } from "@base/identity/list";
import type { DeliveryKey, InstanceId } from "@core/storage/key";
import type { borrow, mut, uint32 } from "@platform/core";
import { kindSlice } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { viewName } from "../../layout/view.js";
import { concat } from "../../platform/format.js";
import { moduleName } from "../../selection/modules.js";
import { functionName } from "../../selection/names.js";
import { callerLoan, lendsInput } from "../../layout/loan.js";
import { SliceView, Trait, TraitEnd, TraitCall, TraitMethod } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import { type Forms, contentType, valueType } from "./typing.js";

function method(tree: mut<Tree>, forms: Forms, signature: CallSignature, id: InstanceId | null): TraitMethod | null {
    // Provided functions take the concrete receiver as their first ordinary input.
    if (signature.inputs.count === 0) return null;
    const receiver = forms.program.rows.inputs.at(forms.program.rows.pool.at(signature.inputs, 0));
    const access = receiver.content.owned() ? "owned" : receiver.content.mutable() ? "mut" : "read";
    let inputs = new IdList<Type>();
    for (let i: uint32 = 1; i < signature.inputs.count; i += 1) {
        const input = forms.program.rows.inputs.at(forms.program.rows.pool.at(signature.inputs, i));
        const type = contentType(tree, forms, input.type, input.content, !lendsInput(forms.program, signature, i));
        if (type === null) return null;
        inputs.append(tree.types.add(type));
    }
    const result = contentType(tree, forms, signature.result, signature.content, false);
    if (result === null) return null;
    const run = tree.types.run(inputs);
    if (id === null) return new TraitMethod(null, run, result, access);
    const instance = forms.program.rows.instances.at(id);
    const home = concat("crate::", concat(moduleName(instance.module), "::"));
    const path = concat(home, functionName(id));
    const contract = callerLoan(forms.program, forms.layout, signature, instance.form.waits || instance.form.yields);
    const call = new TraitCall(path, invocationEffect(forms, instance), contract);
    return new TraitMethod(call, run, result, access);
}

// Requirements declare the trait. Deliveries supply only concrete implementations.
export function trait(tree: mut<Tree>, forms: Forms, id: TypeId, deliveries: IdList<DeliveryKey>): boolean {
    const layout = forms.program.rows.interfaceLayout(id);
    if (layout === null) return false;
    let trusted = false;
    let declarations = new IdList<TraitMethod>();
    for (let j: uint32 = 0; j < layout.requirements.count; j += 1) {
        const key = forms.program.rows.requirementAt(id, j);
        const signature = forms.program.rows.requirements.at(key).signature;
        if (forms.program.types.binding(signature.origins).count() !== 0 || forms.layout.carriesLoan(signature.result)) trusted = true;
        for (let p: uint32 = 1; p < signature.inputs.count; p += 1) {
            const input = forms.program.rows.inputs.at(forms.program.rows.pool.at(signature.inputs, p));
            if (forms.layout.carriesLoan(input.type)) trusted = true;
        }
        const item = method(tree, forms, signature, null);
        if (item === null) return false;
        declarations.append(tree.methods.add(item));
    }
    const declared = tree.methods.run(declarations);
    const plan: borrow<Releasing> = forms.layout.releasing;
    const walk = plan.group(id) !== null;
    const declaration = new Trait(viewName(id), null, declared, new TraitEnd(false, plan.throws(id), walk, false), trusted);
    tree.items.add(declaration);
    for (let i: uint32 = 0; i < deliveries.count(); i += 1) {
        const row = forms.program.rows.deliveries.at(deliveries.at(i));
        if (!row.seen.same(id)) continue;
        const type = valueType(tree, forms, row.concrete);
        if (type === null) return false;
        const slice = forms.program.types.kind(row.concrete).same(kindSlice);
        if (slice) tree.items.add(new SliceView(declaration, type));
        let methods = new IdList<TraitMethod>();
        for (let j: uint32 = 0; j < row.functions.count; j += 1) {
            const key = forms.program.rows.pool.at(row.functions, j);
            const entry = method(tree, forms, forms.program.rows.instances.at(key).signature, key);
            if (entry === null) return false;
            methods.append(tree.methods.add(entry));
        }
        const run = tree.methods.run(methods);
        const end = new TraitEnd(!slice && plan.has(row.concrete), plan.throws(row.concrete), walk, walk && plan.group(row.concrete) !== null);
        tree.items.add(new Trait(viewName(id), type, run, end, trusted));
    }
    return true;
}
